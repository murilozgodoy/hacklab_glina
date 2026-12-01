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
// - carteira bloqueada entra normalmente (o bloqueio impede mover, não tira a posse). Esta
//   decisão ainda está aberta na seção 12.
import { MAX_FOLHAS } from "./constantes";
import { campoParaHex, hexParaCampo, raizDaFoto, validarFoto } from "./foto";
import { normalizarEndereco } from "./movimentos";
import type { Cache, Endereco, Foto } from "./tipos";

const LIMITE_U64 = 2n ** 64n;

export type MotivoForaDaFoto =
  | "SEM_CADEADO"
  | "SALDO_ZERO"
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
  carteiras: Readonly<Record<string, { saldo: bigint; impressao: string | null }>>;
};

export type FotoMontada = {
  foto: Foto;
  /** Raiz da árvore: é o número que vai para o contrato Cadeados. */
  raiz: bigint;
  raizHex: string;
  /** Carteiras que ficaram fora e por quê, em ordem de endereço. */
  fora: { carteira: Endereco; motivo: MotivoForaDaFoto }[];
};

export type CodigoErroSnapshot = "CADEADOS_DEMAIS" | "FOTO_VAZIA" | "SALDO_DIVERGENTE";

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
 * `blocoFinal` do cache. Recusa se alguma carteira com cadeado tiver o saldo do contrato
 * diferente do histórico: não se publica foto de dado que não bate.
 */
export async function fotoDoCache(cache: Cache, onde: { snapshotId: number; dataISO: string }): Promise<FotoMontada> {
  const carteiras: Record<string, { saldo: bigint; impressao: string | null }> = {};
  for (const [carteira, c] of Object.entries(cache.carteiras)) {
    if (c.impressao !== null && !c.consistente) {
      throw new ErroSnapshot("SALDO_DIVERGENTE", `carteira ${carteira}: contrato ${c.saldoOnChain}, histórico ${c.saldoReconstruido}`);
    }
    carteiras[carteira] = { saldo: BigInt(c.saldoOnChain), impressao: c.impressao };
  }
  return montarFoto({ snapshotId: onde.snapshotId, bloco: cache.blocoFinal, dataISO: onde.dataISO, carteiras });
}
