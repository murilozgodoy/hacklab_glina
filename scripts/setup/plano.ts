// Plano do setup: função pura que transforma a configuração no cenário inteiro do fundo FICTÍCIO
// (carteiras, papéis, quantidades e passos em ordem). Sem rede, sem relógio e sem sorteio: a mesma
// configuração dá sempre o mesmo plano. Seções 5.2 (Setup) e 6.1 do CLAUDE.md.
//
// O plano não carrega segredo nenhum (nem chave, nem frase, nem segredo de cadeado): só endereços,
// quantidades e a ordem das transações. Quantidades sempre em texto, em unidades mínimas
// (1 cota = 1000000, decimals 6). Nada de ponto flutuante.
//
// Enquanto monta os passos, o plano mantém um livro de saldos e bloqueios com as mesmas regras do
// CotaToken (ADR 0023). Um passo que a rede recusaria faz o plano falhar aqui, antes de gastar gás.
import { converterBRLparaCotas, type Endereco, type TipoAnomalia } from "@hacklab/nucleo";
import { isAddress, keccak256, stringToBytes, stringToHex, type Hex } from "viem";
import { criarDerivador } from "./contas";

export const FASES = [
  "contratos",
  "papeis",
  "fundos",
  "movimentos",
  "bloqueios",
  "tentativas",
  "desbloqueios",
  "cadeados",
  "valor",
] as const;
export type Fase = (typeof FASES)[number];

/** Rótulos fixos das carteiras de exemplo (seção 5.2). A demo usa estes nomes. */
export const ROTULOS = ["aportes", "bloqueio", "sem-movimentacao", "zerada", "atencao", "acima-de-1-milhao"] as const;
export type Rotulo = (typeof ROTULOS)[number];

/**
 * Rótulos extras para as telas do comprovante (/provar), os mesmos de web/public/dev/exemplos.json.
 * Vão no campo `rotulosComprovante` da mesma carteira de exemplo; não criam carteira nova.
 * O plano confere que cada um é verdade com o preço e o câmbio usados.
 */
export const ROTULOS_DE_COMPROVANTE: Record<Rotulo, readonly string[]> = {
  aportes: ["passa-60-mil"], // tem pelo menos R$ 60 mil e não chega a R$ 1 milhão
  bloqueio: [],
  "sem-movimentacao": [],
  zerada: [],
  atencao: ["nao-passa"], // tem cadeado e saldo, mas fica abaixo de R$ 60 mil
  "acima-de-1-milhao": ["passa-1-milhao"],
};

export type Perfil = "exemplo" | "investidor" | "externa" | "sem-cadastro";

/** Todos os tipos que o motor de dados conhece. O `satisfies` quebra a compilação se o nucleo/ ganhar um tipo novo. */
const TODOS_OS_TIPOS = {
  EMISSAO_SEM_REFERENCIA: true,
  ORIGEM_DESCONHECIDA: true,
  DESTINO_SEM_CADASTRO: true,
  TENTATIVA_COM_BLOQUEIO: true,
  SALDO_DIVERGENTE: true,
  EVENTO_DUPLICADO: true,
  VALOR_DESATUALIZADO: true,
} satisfies Record<TipoAnomalia, true>;
export const TIPOS_DE_ANOMALIA = Object.keys(TODOS_OS_TIPOS) as TipoAnomalia[];

/** Anomalias que nenhuma transação de verdade produz, e por quê. O setup não tenta fabricá-las. */
export const ANOMALIAS_FORA_DA_REDE: Partial<Record<TipoAnomalia, string>> = {
  SALDO_DIVERGENTE:
    "O saldo do contrato é sempre a soma dos Transfer. Só diverge com leitura incompleta ou dado adulterado, nunca por uma transação.",
  EVENTO_DUPLICADO:
    "Cada log tem um id único (txHash:logIndex). A repetição só aparece quando a mesma leitura entra duas vezes na lista, fora da rede.",
};

export type ConfigDoPlano = {
  /** Frase das carteiras de teste (SETUP_MNEMONIC). */
  mnemonico: string;
  /** Endereço de quem publica os contratos. Fica com o papel ADMIN. */
  admin: string;
  /** De 30 a 50. Padrão: 36. */
  nCarteiras?: number;
  /** Preço da cota em dólar, 6 casas. Padrão ilustrativo da seção 4.5: US$ 10,20. */
  precoCotaUSD6?: string;
  /** Câmbio de reais por dólar, 6 casas. Padrão ilustrativo: R$ 5,00. */
  cambioBRLporUSD6?: string;
  /** Moeda de teste, em wei, para cada carteira que assina alguma transação. */
  weiPorCarteira?: string;
  /** Moeda de teste, em wei, para EMISSOR e COMPLIANCE, que assinam muitas. */
  weiPorPapel?: string;
  /** Fase valor: publica o valor da cota de uma foto. Com `precoErradoUSD6`, publica o errado e corrige. */
  valor?: { snapshotId: number; dataISO: string; precoErradoUSD6?: string };
};

export const N_CARTEIRAS_PADRAO = 36;
export const PRECO_PADRAO_USD6 = "10200000";
export const CAMBIO_PADRAO_BRL6 = "5000000";
/**
 * Valor que fica no campo `wei` dos passos da fase fundos (fora da assinatura do plano). A quantia
 * mandada de verdade NÃO sai daqui: sai do orçamento de cada carteira (setup/orcamento.ts, gás
 * previsto dos passos dela x preço máximo da execução). SETUP_WEI_POR_CARTEIRA e SETUP_WEI_POR_PAPEL,
 * quando informados, viram mínimos (setup/executar.ts).
 */
export const WEI_POR_CARTEIRA_PADRAO = "2000000000000000";
/** Idem, para EMISSOR e COMPLIANCE. */
export const WEI_POR_PAPEL_PADRAO = "10000000000000000";
export const GRUPO_MINIMO = 5;

export const MOTIVO_DO_BLOQUEIO = "Revisão cadastral pendente (dado fictício)";
export const MOTIVO_DA_CORRECAO = "Erro de digitação no preço da cota (dado fictício)";

export type CarteiraDoPlano = {
  /** Índice de derivação na frase: m/44'/60'/0'/0/índice. */
  indice: number;
  /** Nome curto, único, usado nos ids dos passos. */
  nome: string;
  rotulo: Rotulo | null;
  perfil: Perfil;
  endereco: Endereco;
  /** Registra um cadeado no contrato Cadeados. */
  cadeado: boolean;
  /** Depois de registrar, troca de cadeado uma vez (`trocarCadeado`). */
  trocaCadeado: boolean;
  /** Faz parte da estrutura: entra em cadastradas.json. */
  cadastrada: boolean;
  /** Saldo esperado no fim do setup, em unidades mínimas. */
  saldoFinal: string;
  bloqueadaNoFim: boolean;
};

type Comum = {
  /** `fase:sequência:descrição`. Estável: é a chave do passo no arquivo de estado. */
  id: string;
  fase: Fase;
  /** Passos vizinhos com o mesmo lote são enviados juntos; no Anvil, caem no mesmo bloco. */
  lote: string | null;
  /** Quem assina a transação. */
  assinante: Endereco;
};

export type Passo = Comum &
  (
    | { tipo: "publicar"; contrato: "CotaToken" | "Cadeados" | "ValorCota" }
    | { tipo: "fundos"; para: Endereco; wei: string }
    | { tipo: "emitir"; para: Endereco; quantidade: string; refPagamento: Hex }
    | { tipo: "transferir"; de: Endereco; para: Endereco; quantidade: string }
    | { tipo: "resgatar"; de: Endereco; quantidade: string }
    | { tipo: "bloquear"; carteira: Endereco; motivo: string }
    | { tipo: "desbloquear"; carteira: Endereco }
    | {
        /** Transação que PRECISA ser recusada pelo contrato, com CarteiraBloqueada. `null` é o endereço zero. */
        tipo: "tentativa";
        acao: "transferir" | "emitir" | "resgatar";
        de: Endereco | null;
        para: Endereco | null;
        quantidade: string;
        bloqueada: Endereco;
        refPagamento?: Hex;
      }
    | { tipo: "publicarValor"; snapshotId: number; dataISO: string; precoCotaUSD6: string; cambioBRLporUSD6: string }
    | { tipo: "corrigirValor"; snapshotId: number; precoCotaUSD6: string; cambioBRLporUSD6: string; motivo: string }
  );

export type AnomaliaPlanejada = { tipo: TipoAnomalia; carteira: Endereco | null; passo: string };

export type Plano = {
  admin: Endereco;
  emissor: { indice: number; endereco: Endereco };
  compliance: { indice: number; endereco: Endereco };
  carteiras: CarteiraDoPlano[];
  passos: Passo[];
  precoCotaUSD6: string;
  cambioBRLporUSD6: string;
  /** Mínimos em unidades mínimas: "pelo menos R$ 60 mil" e "mais de R$ 1 milhão" (seção 4.5). */
  minimos: { sessentaMil: string; umMilhao: string };
  /** Carteiras com cadeado e saldo em cada faixa. A decisão "bloqueada entra na foto?" está aberta: contamos dos dois jeitos. */
  grupos: { sessentaMil: number; umMilhao: number; sessentaMilSemBloqueadas: number; umMilhaoSemBloqueadas: number };
  /** O que o motor de dados deve acusar depois do setup, com a lista `cadastradas`. */
  anomalias: AnomaliaPlanejada[];
  /** Endereços conhecidos da estrutura (para `detectarAnomalias`): quem publica, papéis e investidores. */
  cadastradas: Endereco[];
  suprimentoFinal: string;
};

// Índices de derivação. O 0 fica reservado: no Anvil é a própria conta que publica.
const INDICE_EMISSOR = 1;
const INDICE_COMPLIANCE = 2;
const PRIMEIRO_INDICE = 3;
const N_FIXAS = 9; // seis exemplos + externa + sem-cadastro + so-transferencia
const TAMANHO_DO_LOTE = 8;

// Quantidades em unidades mínimas. u(1500) = 1.500 cotas.
const u = (cotas: number): bigint => BigInt(cotas) * 1_000_000n;
// Investidores genéricos em três faixas, pelo preço ilustrativo (1 cota = R$ 51,00):
// grande passa de R$ 1 milhão; médio passa de R$ 60 mil; pequeno fica abaixo.
const GRANDE = { base: 19_700_000_000n, passo: 2_650_250_000n };
const MEDIO = { base: 1_200_000_000n, passo: 1_375_500_000n };
const PEQUENO = { base: 80_000_000n, passo: 77_250_000n };
/** Posições (entre os genéricos) que ficam sem cadeado: um pequeno, um médio e um grande. */
const GENERICOS_SEM_CADEADO = [2, 7, 12];
const GENERICO_QUE_RECEBE = 1; // médio; recebe da "aportes" e é quem troca de cadeado
const GENERICO_QUE_ENVIA = 4; // médio; envia para a "so-transferencia" e para a carteira de fora
const GENERICO_QUE_RESGATA = 5; // pequeno; resgate parcial

const INTEIRO_POSITIVO = /^[1-9][0-9]*$/;
const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const U64 = 2n ** 64n;

function inteiroPositivo(texto: string | undefined, padrao: string, nome: string): string {
  const valor = texto ?? padrao;
  if (typeof valor !== "string" || !INTEIRO_POSITIVO.test(valor)) {
    throw new RangeError(`${nome} precisa ser um inteiro positivo em texto: ${String(valor)}`);
  }
  return valor;
}

function dataValida(dataISO: string): boolean {
  const m = typeof dataISO === "string" ? DATA_ISO.exec(dataISO) : null;
  if (m === null) return false;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

/** Referência de pagamento FICTÍCIA, legível no explorador: o texto em ASCII, completado com zeros. */
function referencia(n: number): Hex {
  return stringToHex(`PAGAMENTO-FICTICIO-${String(n).padStart(4, "0")}`, { size: 32 });
}
const SEM_REFERENCIA = `0x${"00".repeat(32)}` as Hex;

/**
 * Passos da fase valor para uma foto. Com `precoErradoUSD6`, a gestora publica o preço errado e
 * corrige em seguida, com motivo: é o que faz o motor acusar VALOR_DESATUALIZADO (situação CORRIGIDO).
 */
export function passosDoValor(e: {
  admin: Endereco;
  snapshotId: number;
  dataISO: string;
  precoCotaUSD6: string;
  cambioBRLporUSD6: string;
  precoErradoUSD6?: string | undefined;
}): { passos: Passo[]; anomalias: AnomaliaPlanejada[] } {
  if (!Number.isSafeInteger(e.snapshotId) || e.snapshotId < 1) {
    throw new RangeError(`o número da foto precisa ser um inteiro a partir de 1: ${e.snapshotId}`);
  }
  if (!dataValida(e.dataISO)) throw new RangeError(`a data da foto precisa ser AAAA-MM-DD e existir no calendário: ${e.dataISO}`);
  const preco = inteiroPositivo(e.precoCotaUSD6, PRECO_PADRAO_USD6, "o preço da cota");
  const cambio = inteiroPositivo(e.cambioBRLporUSD6, CAMBIO_PADRAO_BRL6, "o câmbio");
  const comum = { fase: "valor" as const, lote: null, assinante: e.admin };
  if (e.precoErradoUSD6 === undefined) {
    return {
      passos: [
        { ...comum, id: `valor:publicar:${e.snapshotId}`, tipo: "publicarValor", snapshotId: e.snapshotId, dataISO: e.dataISO, precoCotaUSD6: preco, cambioBRLporUSD6: cambio },
      ],
      anomalias: [],
    };
  }
  const errado = inteiroPositivo(e.precoErradoUSD6, "", "o preço errado");
  if (errado === preco) throw new RangeError("o preço errado é igual ao certo: o contrato recusa correção que não muda nada");
  const corrigir = `valor:corrigir:${e.snapshotId}`;
  return {
    passos: [
      { ...comum, id: `valor:publicar:${e.snapshotId}`, tipo: "publicarValor", snapshotId: e.snapshotId, dataISO: e.dataISO, precoCotaUSD6: errado, cambioBRLporUSD6: cambio },
      { ...comum, id: corrigir, tipo: "corrigirValor", snapshotId: e.snapshotId, precoCotaUSD6: preco, cambioBRLporUSD6: cambio, motivo: MOTIVO_DA_CORRECAO },
    ],
    anomalias: [{ tipo: "VALOR_DESATUALIZADO", carteira: null, passo: corrigir }],
  };
}

export function montarPlano(config: ConfigDoPlano): Plano {
  const nCarteiras = config.nCarteiras ?? N_CARTEIRAS_PADRAO;
  if (!Number.isSafeInteger(nCarteiras) || nCarteiras < 30 || nCarteiras > 50) {
    throw new RangeError(`o número de carteiras precisa ser um inteiro de 30 a 50: ${nCarteiras}`);
  }
  if (typeof config.admin !== "string" || !isAddress(config.admin, { strict: false })) {
    throw new Error(`o endereço de quem publica não é um endereço válido: ${String(config.admin)}`);
  }
  const admin = config.admin.toLowerCase() as Endereco;
  const precoCotaUSD6 = inteiroPositivo(config.precoCotaUSD6, PRECO_PADRAO_USD6, "o preço da cota");
  const cambioBRLporUSD6 = inteiroPositivo(config.cambioBRLporUSD6, CAMBIO_PADRAO_BRL6, "o câmbio");
  const weiPorCarteira = inteiroPositivo(config.weiPorCarteira, WEI_POR_CARTEIRA_PADRAO, "a moeda de teste por carteira");
  const weiPorPapel = inteiroPositivo(config.weiPorPapel, WEI_POR_PAPEL_PADRAO, "a moeda de teste por papel");

  const derivar = criarDerivador(config.mnemonico);
  const enderecoDe = (indice: number) => derivar(indice).address.toLowerCase() as Endereco;
  const emissor = { indice: INDICE_EMISSOR, endereco: enderecoDe(INDICE_EMISSOR) };
  const compliance = { indice: INDICE_COMPLIANCE, endereco: enderecoDe(INDICE_COMPLIANCE) };

  // ---------------------------------------------------------------- carteiras
  type Rascunho = Omit<CarteiraDoPlano, "saldoFinal" | "bloqueadaNoFim">;
  const rascunhos: Rascunho[] = [];
  const nova = (nome: string, resto: Pick<Rascunho, "rotulo" | "perfil" | "cadeado" | "cadastrada"> & { trocaCadeado?: boolean }): Rascunho => {
    const indice = PRIMEIRO_INDICE + rascunhos.length;
    const c: Rascunho = { indice, nome, endereco: enderecoDe(indice), trocaCadeado: false, ...resto };
    rascunhos.push(c);
    return c;
  };
  const exemplo = (rotulo: Rotulo, cadeado: boolean) => nova(rotulo, { rotulo, perfil: "exemplo", cadeado, cadastrada: true });

  const normal = exemplo("aportes", true);
  const bloqueada = exemplo("bloqueio", true);
  exemplo("sem-movimentacao", false); // nenhuma transação, nenhum cadeado, nem moeda de teste
  const zerada = exemplo("zerada", true); // cadeado com saldo zero: fica fora da foto (ADR 0023)
  const comAnomalias = exemplo("atencao", true);
  const acima = exemplo("acima-de-1-milhao", true);
  // Fora da estrutura: nunca recebem emissão, não têm cadeado e não entram em cadastradas.json.
  const externa = nova("externa", { rotulo: null, perfil: "externa", cadeado: false, cadastrada: false });
  const semCadastro = nova("sem-cadastro", { rotulo: null, perfil: "sem-cadastro", cadeado: false, cadastrada: false });
  // Da estrutura, mas só recebe por transferência: sem a lista de cadastradas, o motor a acusaria.
  const soTransferencia = nova("so-transferencia", { rotulo: null, perfil: "investidor", cadeado: true, cadastrada: true });

  const genericos: { carteira: Rascunho; aporte: bigint }[] = [];
  for (let g = 0; g < nCarteiras - N_FIXAS; g++) {
    const faixa = [GRANDE, MEDIO, PEQUENO][g % 3]!;
    genericos.push({
      carteira: nova(`investidor-${String(g + 1).padStart(2, "0")}`, {
        rotulo: null,
        perfil: "investidor",
        cadeado: !GENERICOS_SEM_CADEADO.includes(g),
        cadastrada: true,
        trocaCadeado: g === GENERICO_QUE_RECEBE,
      }),
      aporte: faixa.base + BigInt(Math.floor(g / 3)) * faixa.passo,
    });
  }
  const quemRecebe = genericos[GENERICO_QUE_RECEBE]!.carteira;
  const quemEnvia = genericos[GENERICO_QUE_ENVIA]!.carteira;
  const quemResgata = genericos[GENERICO_QUE_RESGATA]!.carteira;

  const enderecos = [emissor.endereco, compliance.endereco, ...rascunhos.map((c) => c.endereco)];
  if (enderecos.includes(admin)) {
    throw new Error("o endereço de quem publica é igual ao de uma carteira derivada da frase: use outra frase ou outra chave");
  }
  if (new Set(enderecos).size !== enderecos.length) throw new Error("a frase gerou endereços repetidos");

  // ---------------------------------------------------------------- livro: as regras do CotaToken
  const saldos = new Map<Endereco, bigint>();
  const bloqueadas = new Set<Endereco>();
  const saldoDe = (c: Endereco) => saldos.get(c) ?? 0n;
  const exigir = (condicao: boolean, id: string, motivo: string) => {
    if (!condicao) throw new Error(`plano inválido no passo ${id}: ${motivo}`);
  };
  const mover = (id: string, de: Endereco | null, para: Endereco | null, qtd: bigint) => {
    exigir(qtd > 0n && qtd < U64, id, "a quantidade precisa ser maior que zero e caber em u64");
    exigir(de === null || !bloqueadas.has(de), id, "quem envia está bloqueada");
    exigir(para === null || !bloqueadas.has(para), id, "quem recebe está bloqueada");
    if (de !== null) {
      exigir(saldoDe(de) >= qtd, id, "saldo insuficiente");
      saldos.set(de, saldoDe(de) - qtd);
    }
    if (para !== null) saldos.set(para, saldoDe(para) + qtd);
  };

  // ---------------------------------------------------------------- passos
  const porFase = new Map<Fase, Passo[]>(FASES.map((f) => [f, []]));
  const anomalias: AnomaliaPlanejada[] = [];
  const idDo = (fase: Fase, descricao: string) =>
    `${fase}:${String(porFase.get(fase)!.length + 1).padStart(3, "0")}:${descricao}`;
  const por = (passo: Passo): string => {
    porFase.get(passo.fase)!.push(passo);
    return passo.id;
  };
  const nomeDe = new Map(rascunhos.map((c) => [c.endereco, c.nome]));
  const nome = (c: Endereco) => nomeDe.get(c)!;

  let nReferencia = 0;
  const emitir = (para: Rascunho, qtd: bigint, opcoes: { lote?: string; semReferencia?: boolean } = {}) => {
    const id = idDo("movimentos", `emitir:${para.nome}`);
    mover(id, null, para.endereco, qtd);
    por({
      id,
      fase: "movimentos",
      lote: opcoes.lote ?? null,
      assinante: emissor.endereco,
      tipo: "emitir",
      para: para.endereco,
      quantidade: qtd.toString(),
      refPagamento: opcoes.semReferencia ? SEM_REFERENCIA : referencia(++nReferencia),
    });
    if (opcoes.semReferencia) anomalias.push({ tipo: "EMISSAO_SEM_REFERENCIA", carteira: para.endereco, passo: id });
  };
  const transferir = (de: Rascunho, para: Rascunho, qtd: bigint): string => {
    const id = idDo("movimentos", `transferir:${de.nome}:${para.nome}`);
    mover(id, de.endereco, para.endereco, qtd);
    return por({ id, fase: "movimentos", lote: null, assinante: de.endereco, tipo: "transferir", de: de.endereco, para: para.endereco, quantidade: qtd.toString() });
  };
  const resgatar = (de: Rascunho, qtd: bigint) => {
    const id = idDo("movimentos", `resgatar:${de.nome}`);
    mover(id, de.endereco, null, qtd);
    por({ id, fase: "movimentos", lote: null, assinante: de.endereco, tipo: "resgatar", de: de.endereco, quantidade: qtd.toString() });
  };
  const bloquear = (c: Rascunho, motivo: string) => {
    const id = idDo("bloqueios", `bloquear:${c.nome}`);
    exigir(!bloqueadas.has(c.endereco), id, "a carteira já está bloqueada");
    bloqueadas.add(c.endereco);
    por({ id, fase: "bloqueios", lote: "bloqueios", assinante: compliance.endereco, tipo: "bloquear", carteira: c.endereco, motivo });
  };
  const desbloquear = (c: Rascunho) => {
    const id = idDo("desbloqueios", `desbloquear:${c.nome}`);
    exigir(bloqueadas.has(c.endereco), id, "a carteira não está bloqueada");
    bloqueadas.delete(c.endereco);
    por({ id, fase: "desbloqueios", lote: null, assinante: compliance.endereco, tipo: "desbloquear", carteira: c.endereco });
  };
  const tentativa = (acao: "transferir" | "emitir" | "resgatar", de: Rascunho | null, para: Rascunho | null, qtd: bigint) => {
    const quem = [de, para].filter((c): c is Rascunho => c !== null);
    const descricao = `${acao}:${quem.map((c) => c.nome).join(":")}`;
    const id = idDo("tentativas", descricao);
    // O contrato confere primeiro quem envia, depois quem recebe (CotaToken._update).
    const alvo = quem.find((c) => bloqueadas.has(c.endereco));
    exigir(alvo !== undefined, id, "nenhuma das duas carteiras está bloqueada: a transação passaria");
    exigir(qtd > 0n && qtd < U64, id, "a quantidade precisa ser maior que zero e caber em u64");
    const assinante = acao === "emitir" ? emissor.endereco : de!.endereco;
    por({
      id,
      fase: "tentativas",
      lote: null,
      assinante,
      tipo: "tentativa",
      acao,
      de: de?.endereco ?? null,
      para: para?.endereco ?? null,
      quantidade: qtd.toString(),
      bloqueada: alvo!.endereco,
      ...(acao === "emitir" ? { refPagamento: referencia(++nReferencia) } : {}),
    });
    anomalias.push({ tipo: "TENTATIVA_COM_BLOQUEIO", carteira: alvo!.endereco, passo: id });
  };

  // Fase contratos.
  for (const contrato of ["CotaToken", "Cadeados", "ValorCota"] as const) {
    por({ id: idDo("contratos", `publicar:${contrato}`), fase: "contratos", lote: null, assinante: admin, tipo: "publicar", contrato });
  }

  // Fase movimentos. Primeiro os aportes iniciais, em lotes (no Anvil, cada lote é um bloco só).
  emitir(normal, u(1000), { lote: "emissoes-exemplos" });
  emitir(bloqueada, u(2000), { lote: "emissoes-exemplos" });
  emitir(zerada, u(800), { lote: "emissoes-exemplos" });
  emitir(comAnomalias, u(150), { lote: "emissoes-exemplos", semReferencia: true });
  emitir(acima, u(15000), { lote: "emissoes-exemplos" });
  genericos.forEach((g, i) => emitir(g.carteira, g.aporte, { lote: `emissoes-investidores-${Math.floor(i / TAMANHO_DO_LOTE) + 1}` }));

  // Depois a história, uma transação por bloco.
  emitir(normal, u(300)); // segundo aporte
  emitir(acima, u(10000));
  emitir(normal, u(250)); // terceiro aporte
  transferir(normal, quemRecebe, u(45));
  transferir(normal, normal, u(5)); // para a própria carteira: o saldo não muda
  transferir(quemEnvia, soTransferencia, u(60)); // dentro da estrutura: sem anomalia, graças à lista de cadastradas
  const paraFora = transferir(quemEnvia, externa, u(40));
  anomalias.push({ tipo: "DESTINO_SEM_CADASTRO", carteira: quemEnvia.endereco, passo: paraFora });
  const deFora = transferir(externa, comAnomalias, u(25));
  anomalias.push({ tipo: "ORIGEM_DESCONHECIDA", carteira: comAnomalias.endereco, passo: deFora });
  const paraSemCadastro = transferir(comAnomalias, semCadastro, u(10));
  anomalias.push({ tipo: "DESTINO_SEM_CADASTRO", carteira: comAnomalias.endereco, passo: paraSemCadastro });
  resgatar(zerada, u(300)); // resgate parcial
  resgatar(zerada, u(500)); // resgate do resto: saldo zero
  resgatar(quemResgata, 57_250_000n);
  resgatar(normal, u(5));

  // Fase bloqueios: um com motivo (fica até o fim) e um sem motivo (desbloqueado depois das tentativas).
  bloquear(bloqueada, MOTIVO_DO_BLOQUEIO);
  bloquear(comAnomalias, "");

  // Fase tentativas: transações que o contrato precisa recusar (seção 6.2). Os dois sentidos da
  // transferência, mais emissão e resgate, que são recusados pelo mesmo motivo (ADR 0023).
  tentativa("transferir", bloqueada, normal, u(10)); // a bloqueada tenta enviar
  tentativa("transferir", normal, bloqueada, u(10)); // alguém tenta enviar para a bloqueada
  tentativa("emitir", null, bloqueada, u(100));
  tentativa("resgatar", bloqueada, null, u(50));
  tentativa("transferir", comAnomalias, normal, u(5)); // entre o bloqueio sem motivo e o desbloqueio

  // Fase desbloqueios.
  desbloquear(comAnomalias);

  // Fase fundos: só para quem assina alguma coisa (inclusive o `registrar` do próprio cadeado).
  const assinam = new Set<Endereco>();
  for (const passos of porFase.values()) for (const p of passos) assinam.add(p.assinante);
  for (const c of rascunhos) if (c.cadeado) assinam.add(c.endereco);
  assinam.delete(admin);
  const fundo = (para: Endereco, descricao: string, wei: string, lote: string) =>
    por({ id: idDo("fundos", descricao), fase: "fundos", lote, assinante: admin, tipo: "fundos", para, wei });
  fundo(emissor.endereco, "emissor", weiPorPapel, "fundos-papeis");
  fundo(compliance.endereco, "compliance", weiPorPapel, "fundos-papeis");
  rascunhos
    .filter((c) => assinam.has(c.endereco))
    .forEach((c, i) => fundo(c.endereco, nome(c.endereco), weiPorCarteira, `fundos-carteiras-${Math.floor(i / TAMANHO_DO_LOTE) + 1}`));

  // Fase valor (opcional).
  if (config.valor !== undefined) {
    const valor = passosDoValor({ admin, ...config.valor, precoCotaUSD6, cambioBRLporUSD6 });
    for (const p of valor.passos) por(p);
    anomalias.push(...valor.anomalias);
  }

  // ---------------------------------------------------------------- resultado e conferências
  const carteiras: CarteiraDoPlano[] = rascunhos.map((c) => ({
    ...c,
    saldoFinal: saldoDe(c.endereco).toString(),
    bloqueadaNoFim: bloqueadas.has(c.endereco),
  }));
  const preco = { precoCotaUSD6: BigInt(precoCotaUSD6), cambioBRLporUSD6: BigInt(cambioBRLporUSD6) };
  const minimos = {
    sessentaMil: converterBRLparaCotas({ valorBRL6: 60_000_000_000n, ...preco }).toString(),
    umMilhao: converterBRLparaCotas({ valorBRL6: 1_000_000_000_000n, ...preco, estrito: true }).toString(),
  };
  const grupo = (minimo: string, semBloqueadas: boolean) =>
    carteiras.filter(
      (c) => c.cadeado && BigInt(c.saldoFinal) > 0n && BigInt(c.saldoFinal) >= BigInt(minimo) && !(semBloqueadas && c.bloqueadaNoFim),
    ).length;
  const grupos = {
    sessentaMil: grupo(minimos.sessentaMil, false),
    umMilhao: grupo(minimos.umMilhao, false),
    sessentaMilSemBloqueadas: grupo(minimos.sessentaMil, true),
    umMilhaoSemBloqueadas: grupo(minimos.umMilhao, true),
  };
  if (grupos.sessentaMilSemBloqueadas < GRUPO_MINIMO || grupos.umMilhaoSemBloqueadas < GRUPO_MINIMO) {
    throw new Error(
      `grupo de anonimato pequeno com este preço e câmbio: ${grupos.sessentaMilSemBloqueadas} com pelo menos R$ 60 mil e ` +
        `${grupos.umMilhaoSemBloqueadas} com mais de R$ 1 milhão (o mínimo é ${GRUPO_MINIMO} em cada faixa)`,
    );
  }

  // Os rótulos do comprovante precisam ser verdade com este preço e câmbio.
  const saldoDoRotulo = (rotulo: Rotulo) => BigInt(carteiras.find((c) => c.rotulo === rotulo)!.saldoFinal);
  const [minimo60, minimo1M] = [BigInt(minimos.sessentaMil), BigInt(minimos.umMilhao)];
  if (
    !(saldoDoRotulo("aportes") >= minimo60 && saldoDoRotulo("aportes") < minimo1M) ||
    !(saldoDoRotulo("atencao") > 0n && saldoDoRotulo("atencao") < minimo60) ||
    !(saldoDoRotulo("acima-de-1-milhao") >= minimo1M)
  ) {
    throw new Error(
      "com este preço e câmbio as carteiras de exemplo não servem mais de exemplo do comprovante: " +
        `"aportes" precisa ter de ${minimo60} a ${minimo1M} unidades, "atencao" menos de ${minimo60} e "acima-de-1-milhao" pelo menos ${minimo1M}`,
    );
  }

  return {
    admin,
    emissor,
    compliance,
    carteiras,
    passos: FASES.flatMap((f) => porFase.get(f)!),
    precoCotaUSD6,
    cambioBRLporUSD6,
    minimos,
    grupos,
    anomalias,
    cadastradas: [admin, emissor.endereco, compliance.endereco, ...carteiras.filter((c) => c.cadastrada).map((c) => c.endereco)],
    suprimentoFinal: [...saldos.values()].reduce((s, v) => s + v, 0n).toString(),
  };
}

/**
 * Assinatura do plano: muda se as carteiras, as quantidades ou a ordem dos passos mudarem.
 * O arquivo de estado guarda a assinatura; se ela mudar, o setup se recusa a continuar por cima.
 * A fase valor, o preço e o câmbio ficam de fora: cada foto nova traz passos novos, e o valor da
 * cota muda todo dia sem mudar o cenário. A quantia de moeda de teste por carteira também.
 */
export function assinaturaDoPlano(plano: Plano): string {
  const fixo = {
    admin: plano.admin,
    emissor: plano.emissor,
    compliance: plano.compliance,
    carteiras: plano.carteiras,
    // A quantia de moeda de teste também fica de fora: dá para aumentá-la no meio do caminho.
    passos: plano.passos.filter((p) => p.fase !== "valor").map((p) => (p.tipo === "fundos" ? { ...p, wei: "" } : p)),
  };
  return keccak256(stringToBytes(JSON.stringify(fixo)));
}
