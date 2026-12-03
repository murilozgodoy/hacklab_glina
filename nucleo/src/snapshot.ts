// Snapshot: monta a foto pública do dia (seção 6.3) a partir de "carteira -> cadeado e saldo".
// Função pura sobre o foto.ts e a arvore.ts; a leitura da rede e a publicação da raiz ficam
// em scripts/snapshot.ts. Roda no navegador, para qualquer pessoa refazer a foto e auditar.
//
// Regras (seção 5.2 e ADR 0023):
// - só entra carteira com cadeado registrado E saldo maior que zero. Qualquer carteira pode
//   registrar um cadeado, e a árvore só tem 256 posições: sem a regra do saldo, um
//   desconhecido lotaria a foto com carteiras vazias;
// - folhas em ordem crescente de impressão, como número inteiro;
// - mais de 256 cadeados não cabe: o snapshot recusa e avisa;
// - carteira bloqueada NÃO entra. É para combinar com a tela /cota, que não oferece o comprovante
//   a carteira bloqueada: se ela estivesse na foto, daria para gerar o comprovante por fora;
// - quando o cache conhece a AprovacaoGestora (ADR 0028), cadeado não aprovado ou revogado pela
//   gestora NÃO entra. Assim, comprovante aceito também quer dizer "cliente verificado pela gestora".
import { MAX_FOLHAS } from "./constantes";
import { converterBRLparaCotas } from "./conversao";
import { GRUPO_MINIMO_DE_ANONIMATO, campoParaHex, grupoDeAnonimato, hexParaCampo, raizDaFoto, validarFoto } from "./foto";
import { normalizarEndereco } from "./movimentos";
import type { Cache, Endereco, Foto } from "./tipos";

const LIMITE_U64 = 2n ** 64n;

export type MotivoForaDaFoto =
  | "SEM_CADEADO"
  | "SALDO_ZERO"
  | "BLOQUEADA"
  /** Cadeado que a gestora não aprovou, ou revogou (ADR 0028). */
  | "NAO_APROVADA"
  /** O contrato não deixa registrar, mas a foto se defende de novo: uma linha ruim não derruba as outras. */
  | "IMPRESSAO_INVALIDA"
  | "IMPRESSAO_REPETIDA"
  | "SALDO_INVALIDO";

export type EntradaDaFoto = {
  snapshotId: number;
  /** Bloco em que os saldos foram lidos. */
  bloco: number;
  /** Dia em Brasília do bloco da foto (ver `diaEmBrasilia`). */
  dataISO: string;
  /** Saldo em unidades mínimas e impressão do cadeado em hexadecimal (`null`: sem cadeado). */
  carteiras: Readonly<Record<string, { saldo: bigint; impressao: string | null; bloqueada?: boolean; /** false: fora da foto (ADR 0028). */ aprovada?: boolean }>>;
};

export type FotoMontada = {
  foto: Foto;
  /** Raiz da árvore: é o número que vai para o contrato Cadeados. */
  raiz: bigint;
  raizHex: string;
  /** Carteiras que ficaram fora e por quê, em ordem de endereço. */
  fora: { carteira: Endereco; motivo: MotivoForaDaFoto }[];
};

export type CodigoErroSnapshot = "CADEADOS_DEMAIS" | "FOTO_VAZIA" | "SALDO_DIVERGENTE" | "BLOCO_DIFERENTE";

export class ErroSnapshot extends Error {
  readonly codigo: CodigoErroSnapshot;
  constructor(codigo: CodigoErroSnapshot, detalhe: string) {
    super(`${codigo}: ${detalhe}`);
    this.name = "ErroSnapshot";
    this.codigo = codigo;
  }
}

/** Dia (AAAA-MM-DD) em Brasília de um instante em segundos. Brasília é UTC-3, sem horário de verão. */
export function diaEmBrasilia(timestampSegundos: number): string {
  return new Date((timestampSegundos - 3 * 3600) * 1000).toISOString().slice(0, 10);
}

export async function montarFoto(entrada: EntradaDaFoto): Promise<FotoMontada> {
  const fora: FotoMontada["fora"] = [];
  const candidatas: { carteira: Endereco; impressao: bigint; saldo: bigint }[] = [];
  const carteiras = Object.entries(entrada.carteiras)
    .map(([carteira, c]) => [normalizarEndereco(carteira), c] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

  for (const [carteira, c] of carteiras) {
    if (c.impressao === null) {
      fora.push({ carteira, motivo: "SEM_CADEADO" });
      continue;
    }
    if (c.bloqueada === true) {
      fora.push({ carteira, motivo: "BLOQUEADA" });
      continue;
    }
    if (c.aprovada === false) {
      fora.push({ carteira, motivo: "NAO_APROVADA" });
      continue;
    }
    const impressao = hexParaCampo(c.impressao.toLowerCase());
    if (impressao === null || impressao === 0n) fora.push({ carteira, motivo: "IMPRESSAO_INVALIDA" });
    else if (typeof c.saldo !== "bigint" || c.saldo < 0n || c.saldo >= LIMITE_U64) fora.push({ carteira, motivo: "SALDO_INVALIDO" });
    else if (c.saldo === 0n) fora.push({ carteira, motivo: "SALDO_ZERO" });
    else candidatas.push({ carteira, impressao, saldo: c.saldo });
  }

  // Duas carteiras com a mesma impressão: não dá para saber de quem é o cadeado. Saem as duas.
  const vezes = new Map<bigint, number>();
  for (const c of candidatas) vezes.set(c.impressao, (vezes.get(c.impressao) ?? 0) + 1);
  const dentro = candidatas.filter((c) => {
    if (vezes.get(c.impressao) === 1) return true;
    fora.push({ carteira: c.carteira, motivo: "IMPRESSAO_REPETIDA" });
    return false;
  });
  fora.sort((a, b) => (a.carteira < b.carteira ? -1 : a.carteira > b.carteira ? 1 : 0));

  if (dentro.length > MAX_FOLHAS) {
    throw new ErroSnapshot("CADEADOS_DEMAIS", `${dentro.length} cadeados com saldo, e a foto só tem ${MAX_FOLHAS} posições`);
  }
  if (dentro.length === 0) {
    throw new ErroSnapshot("FOTO_VAZIA", "nenhuma carteira com cadeado e saldo maior que zero");
  }

  dentro.sort((a, b) => (a.impressao < b.impressao ? -1 : 1));
  const foto = validarFoto({
    snapshotId: entrada.snapshotId,
    bloco: entrada.bloco,
    dataISO: entrada.dataISO,
    profundidade: 8,
    folhas: dentro.map((c) => [campoParaHex(c.impressao), c.saldo.toString()]),
  });
  const raiz = await raizDaFoto(foto);
  return { foto, raiz, raizHex: campoParaHex(raiz), fora };
}

/**
 * Foto a partir do cache do indexador: saldo lido do contrato e cadeado de cada carteira, no
 * `blocoFinal` do cache. Recusa se alguma carteira tiver o saldo do contrato diferente do
 * histórico: não se publica foto de dado que não bate.
 */
export async function fotoDoCache(cache: Cache, onde: { snapshotId: number; dataISO: string }): Promise<FotoMontada> {
  const carteiras: Record<string, { saldo: bigint; impressao: string | null; bloqueada: boolean; aprovada?: boolean }> = {};
  for (const [carteira, c] of Object.entries(cache.carteiras)) {
    // Vale para QUALQUER carteira, com ou sem cadeado: num contrato de verdade, saldo que não bate
    // com o histórico quer dizer evento faltando ou sobrando, e o que falta pode ser de outra
    // carteira (uma que recebeu cotas e nem aparece no cache).
    if (!c.consistente) {
      throw new ErroSnapshot("SALDO_DIVERGENTE", `carteira ${carteira}: contrato ${c.saldoOnChain}, histórico ${c.saldoReconstruido}`);
    }
    carteiras[carteira] = { saldo: BigInt(c.saldoOnChain), impressao: c.impressao, bloqueada: c.bloqueada, ...(c.aprovada !== undefined ? { aprovada: c.aprovada } : {}) };
  }
  return montarFoto({ snapshotId: onde.snapshotId, bloco: cache.blocoFinal, dataISO: onde.dataISO, carteiras });
}

export type Auditoria = {
  snapshotId: number;
  bloco: number;
  folhas: number;
  /** Raiz recalculada a partir da foto, "0x" + 64 algarismos. */
  raizCalculada: string;
  /** Raiz que está no contrato. `null`: não há raiz publicada para esta foto. */
  raizPublicada: string | null;
  raizBate: boolean;
  /**
   * Só quando se informa o cache: a foto refeita a partir dos saldos e dos cadeados lidos da
   * rede tem as mesmas linhas? `faltando`: linhas que deveriam estar na foto e não estão;
   * `sobrando`: linhas que estão na foto e não saem dos dados.
   */
  refeita: { igual: boolean; faltando: [string, string][]; sobrando: [string, string][] } | null;
  /**
   * O que acompanha a raiz e não entra nela: número da foto, bloco, quantidade de linhas e data.
   * Cada item é um campo do arquivo que não é o esperado. Vazio: tudo igual (ou nada foi informado).
   */
  diferencas: { campo: "snapshotId" | "bloco" | "nFolhas" | "dataISO"; naFoto: string; esperado: string }[];
  /** A raiz bate, não há diferenças e, se a foto foi refeita, as linhas são as mesmas. */
  aprovada: boolean;
};

/**
 * Auditoria que qualquer pessoa consegue fazer com dados públicos (seção 5.2):
 * 1. recalcula a raiz a partir da foto e compara com a raiz publicada no contrato;
 * 2. se receber o cache do indexador NO MESMO BLOCO da foto, refaz a foto a partir dos saldos e
 *    dos cadeados e compara linha a linha. Isso pega uma foto bem formada, com a raiz certa,
 *    mas com o saldo de alguém trocado antes da publicação.
 * Foto malformada lança ErroFoto.
 */
export async function auditarFoto(e: {
  foto: unknown;
  raizPublicada: bigint | null;
  cache?: Cache;
  /** Bloco e quantidade de linhas que o contrato guarda junto da raiz (`raizDe`). */
  publicada?: { bloco: number; nFolhas: number };
  /** Número da foto que se pediu para auditar e a data certa (o dia em Brasília do bloco da foto). */
  esperado?: { snapshotId?: number; dataISO?: string };
}): Promise<Auditoria> {
  const foto = validarFoto(e.foto);
  const raizCalculada = await raizDaFoto(foto);
  const raizBate = e.raizPublicada !== null && e.raizPublicada === raizCalculada;

  // A raiz só cobre as linhas (cadeado e saldo). Número, bloco e data vão soltos no arquivo, e é
  // deles que sai a data mostrada no comprovante: confere com o contrato e com o que foi pedido.
  const diferencas: Auditoria["diferencas"] = [];
  const comparar = (campo: Auditoria["diferencas"][number]["campo"], naFoto: string | number, esperado: string | number | undefined) => {
    if (esperado !== undefined && String(naFoto) !== String(esperado)) diferencas.push({ campo, naFoto: String(naFoto), esperado: String(esperado) });
  };
  comparar("snapshotId", foto.snapshotId, e.esperado?.snapshotId);
  comparar("bloco", foto.bloco, e.publicada?.bloco);
  comparar("nFolhas", foto.folhas.length, e.publicada?.nFolhas);
  comparar("dataISO", foto.dataISO, e.esperado?.dataISO);

  let refeita: Auditoria["refeita"] = null;
  if (e.cache !== undefined) {
    // O bloco certo é o que o contrato guarda; sem ele, o do arquivo. (Arquivo com o bloco trocado
    // já saiu em `diferencas`, e ainda dá para comparar as linhas com o cache do bloco certo.)
    const blocoDaFoto = e.publicada?.bloco ?? foto.bloco;
    if (e.cache.blocoFinal !== blocoDaFoto) {
      throw new ErroSnapshot("BLOCO_DIFERENTE", `a foto é do bloco ${blocoDaFoto} e o cache vai até o bloco ${e.cache.blocoFinal}`);
    }
    const esperada = (await fotoDoCache(e.cache, { snapshotId: foto.snapshotId, dataISO: foto.dataISO })).foto;
    // Em minúsculas: a raiz não muda com maiúsculas no hexadecimal, e a comparação também não pode mudar.
    const linha = (f: [string, string]) => `${f[0].toLowerCase()}:${f[1]}`;
    const naFoto = new Set(foto.folhas.map(linha));
    const nosDados = new Set(esperada.folhas.map(linha));
    const faltando = esperada.folhas.filter((f) => !naFoto.has(linha(f)));
    const sobrando = foto.folhas.filter((f) => !nosDados.has(linha(f)));
    refeita = { igual: faltando.length === 0 && sobrando.length === 0, faltando, sobrando };
  }

  return {
    snapshotId: foto.snapshotId,
    bloco: foto.bloco,
    folhas: foto.folhas.length,
    raizCalculada: campoParaHex(raizCalculada),
    raizPublicada: e.raizPublicada === null ? null : campoParaHex(e.raizPublicada),
    raizBate,
    refeita,
    diferencas,
    aprovada: raizBate && diferencas.length === 0 && (refeita === null || refeita.igual),
  };
}

/** Os dois valores usados na demo (seção 4.3): reserva para aluguel e investidor qualificado. */
export const FAIXAS_DA_DEMO = [
  { faixa: "PELO_MENOS_60_MIL", valorBRL6: 60_000_000_000n, estrito: false },
  { faixa: "MAIS_DE_1_MILHAO", valorBRL6: 1_000_000_000_000n, estrito: true },
] as const;

export type GrupoDaFaixa = {
  faixa: string;
  valorBRL6: bigint;
  /** true: "mais de" (investidor qualificado). */
  estrito: boolean;
  /** Mínimo em unidades mínimas de cota, com o preço e o câmbio informados. */
  minimo: bigint;
  /** Quantos cadeados da foto alcançam esse mínimo: é o grupo de anonimato de quem comprova. */
  cadeados: number;
  /** Menos de 5: um comprovante dessa faixa teria privacidade fraca. */
  pequeno: boolean;
};

/**
 * Tamanho do grupo de anonimato de cada faixa de valor, antes de publicar a foto. Uma foto com
 * muitos cadeados ainda pode ter pouca gente acima de um valor alto: o aviso tem de olhar por faixa.
 */
export function gruposPorFaixa(
  foto: Foto,
  preco: { precoCotaUSD6: bigint; cambioBRLporUSD6: bigint },
  faixas: readonly { faixa: string; valorBRL6: bigint; estrito: boolean }[] = FAIXAS_DA_DEMO,
): GrupoDaFaixa[] {
  return faixas.map((f) => {
    const minimo = converterBRLparaCotas({ valorBRL6: f.valorBRL6, ...preco, estrito: f.estrito });
    const cadeados = grupoDeAnonimato(foto, minimo);
    return { faixa: f.faixa, valorBRL6: f.valorBRL6, estrito: f.estrito, minimo, cadeados, pequeno: cadeados < GRUPO_MINIMO_DE_ANONIMATO };
  });
}
