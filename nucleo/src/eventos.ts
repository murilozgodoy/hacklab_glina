// Leitura dos eventos do CotaToken pelo RPC, com viem (seções 5.2 e 6.1, ADR 0015).
//
// Testes: test/eventos.test.ts (cliente de mentira: faixas, confirmações, falhas) e
// test/eventos.anvil.test.ts (o CotaToken de verdade publicado no Anvil). Ainda não foi
// testado contra a Sepolia, porque os contratos não foram publicados lá.
//
// Regras de leitura do ADR 0026 (RPCs públicos da Sepolia medidos em 30/11): só grava até o
// bloco `finalized` (margem fixa de 96 blocos se o RPC não aceitar a etiqueta), faixas de
// 2.000 blocos cortadas ao meio quando o RPC recusa, e erro nunca vira lista vazia.
//
// Este arquivo roda no navegador: nada de APIs do Node aqui.
import type { AbiEvent } from "viem";
import { abiCotaToken } from "./abis";
import { enderecoOuNull, normalizarEndereco, organizarEventos } from "./movimentos";
import type { EventoDePapel } from "./papeis";
import type { Endereco, Evento } from "./tipos";

/**
 * Eventos do CotaToken que a leitura pede (seção 6.1): os cinco do extrato e os dois de papéis
 * do OpenZeppelin, para "quem pode mexer nas cotas". O Approval fica de fora.
 */
const NOMES_DOS_EVENTOS = ["Transfer", "Emissao", "Bloqueio", "Desbloqueio", "Resgate", "RoleGranted", "RoleRevoked"] as const;

// As assinaturas vêm de abis.ts, gerado a partir dos contratos compilados (scripts/gerar-abis.ts)
// e conferido contra eles em test/abis.test.ts: não há uma segunda cópia para ficar diferente.
export const ABI_EVENTOS_COTA_TOKEN: readonly AbiEvent[] = NOMES_DOS_EVENTOS.map((nome) => {
  const evento = (abiCotaToken as readonly { type: string; name?: string }[]).find((item) => item.type === "event" && item.name === nome);
  if (evento === undefined) throw new Error(`o evento ${nome} não está na ABI do CotaToken (rode npm run gerar-abis -w scripts)`);
  return evento as AbiEvent;
});

/** O que usamos de um log já decodificado pelo viem. */
export type LogLido = {
  eventName: string;
  /** Argumentos com nome, como o viem devolve para evento com parâmetros nomeados. */
  args: Readonly<Record<string, unknown>> | readonly unknown[];
  blockNumber: bigint | null;
  logIndex: number | null;
  transactionHash: Endereco | null;
  /** Hora do bloco, quando o RPC já manda junto com o log. */
  blockTimestamp?: bigint | null | undefined;
  /** `true` quando o log foi desfeito por uma reorganização da rede. */
  removed?: boolean | undefined;
};

/** O pedaço do cliente público do viem que a leitura usa. Um `createPublicClient(...)` serve. */
export type ClienteLeitura = {
  getBlockNumber: () => Promise<bigint>;
  getLogs: (pedido: {
    address: Endereco;
    events: readonly AbiEvent[];
    fromBlock: bigint;
    toBlock: bigint;
    strict: true;
  }) => Promise<readonly LogLido[]>;
  getBlock: (
    pedido: { blockNumber: bigint } | { blockTag: "finalized" },
  ) => Promise<{ number: bigint | null; timestamp: bigint }>;
};

export type OpcoesLeitura = {
  /**
   * Até onde ler, contra reorganizações da rede.
   * "finalizado" (padrão): só até o bloco finalizado, uns 17 minutos atrás da ponta na Sepolia.
   * Número: quantos blocos ficar atrás da ponta. Use 0 no Anvil ou para ler os eventos que
   * ainda aguardam confirmação (compare o bloco de cada um com `blocoSeguro`).
   */
  confirmacoes?: number | "finalizado";
  /** Margem em blocos quando o RPC não informa o bloco finalizado. Padrão: 96. */
  margemSemFinalizado?: number;
  /** Quantos blocos por consulta. RPC público tem limite. Padrão: 2000. */
  tamanhoFaixa?: bigint;
  /** Se o RPC recusar uma faixa por ser grande demais, ela é dividida ao meio até este tamanho. Padrão: 10. */
  faixaMinima?: bigint;
};

export type LeituraDeEventos = {
  /** Um item por log, sem repetição, em ordem de bloco e logIndex. */
  eventos: Evento[];
  /** Papéis concedidos e revogados na mesma faixa de blocos (ver papeis.ts). */
  eventosDePapel: EventoDePapel[];
  deBloco: number;
  /** Último bloco de fato lido. Fica em `deBloco - 1` quando ainda não havia bloco confirmado. */
  ateBloco: number;
  /** Bloco mais recente da rede na hora da leitura. */
  blocoAtual: number;
  /**
   * Último bloco que não muda mais: o finalizado ou, se o RPC não informar, a ponta menos a
   * margem. Evento em bloco acima deste ainda está "aguardando confirmação". -1: nenhum ainda.
   */
  blocoSeguro: number;
  /** De onde veio o `blocoSeguro`: o bloco final informado pela rede ou a margem fixa. */
  origemDoBlocoSeguro: OrigemDoBlocoSeguro;
};

/**
 * `FINALIZADO`: o RPC informou o bloco final da rede (etiqueta `finalized`).
 * `MARGEM`: o RPC não informou (ou falhou nisso), e o bloco seguro é a ponta menos a margem fixa.
 */
export type OrigemDoBlocoSeguro = "FINALIZADO" | "MARGEM";

export type CodigoErroDeLeitura =
  /** O RPC não respondeu (fora do ar, limite de chamadas, histórico podado). */
  | "FONTE_INDISPONIVEL"
  /** O RPC respondeu algo que o contrato nunca devolveria. */
  | "RESPOSTA_INVALIDA"
  /** O RPC está em outra rede (chainId diferente do esperado). */
  | "REDE_ERRADA"
  /** Não há contrato no endereço informado. Sem essa checagem, pareceria "sem eventos". */
  | "SEM_CONTRATO"
  /** Há um contrato no endereço, mas não é o esperado (endereços trocados na configuração). */
  | "CONTRATO_ERRADO"
  /**
   * O histórico lido não fecha com o que o contrato responde no mesmo bloco: faltam ou sobram
   * eventos. Não é falha de consulta, e tentar de novo no mesmo RPC não resolve.
   */
  | "HISTORICO_INCOMPLETO";

/** Argumentos do log pelo nome. Lista sem nomes não serve: os campos ficam ausentes e a leitura acusa. */
function nomeados(args: LogLido["args"]): Readonly<Record<string, unknown>> {
  return Array.isArray(args) ? {} : (args as Readonly<Record<string, unknown>>);
}

/** A consulta falhou. É diferente de "não há eventos", que devolve lista vazia. */
export class ErroDeLeitura extends Error {
  /** Para a tela escolher a mensagem no catálogo. Mesmos nomes do ErroDeFonte (fontes-rede.ts). */
  readonly codigo: CodigoErroDeLeitura;
  constructor(mensagem: string, opcoes: { cause?: unknown; codigo?: CodigoErroDeLeitura } = {}) {
    super(mensagem, "cause" in opcoes ? { cause: opcoes.cause } : undefined);
    this.name = "ErroDeLeitura";
    this.codigo = opcoes.codigo ?? "FONTE_INDISPONIVEL";
  }
}

export const MARGEM_SEM_FINALIZADO_PADRAO = 96;
export const TAMANHO_FAIXA_PADRAO = 2000n;
export const FAIXA_MINIMA_PADRAO = 10n;

/**
 * O erro parece ser "faixa grande demais" ou "resposta grande demais"? Só nesse caso vale a
 * pena dividir a faixa. RPC fora do ar, limite de chamadas e histórico podado (erro 4444)
 * não melhoram com faixas menores: dividir só multiplicaria as chamadas.
 */
export function pareceLimiteDeFaixa(erro: unknown): boolean {
  const textos: string[] = [];
  for (let e: unknown = erro, i = 0; e !== null && e !== undefined && i < 6; i++) {
    if (typeof e === "string") textos.push(e);
    if (typeof e !== "object") break;
    const o = e as { message?: unknown; details?: unknown; shortMessage?: unknown; cause?: unknown };
    for (const t of [o.message, o.details, o.shortMessage]) if (typeof t === "string") textos.push(t);
    e = o.cause;
  }
  const texto = textos.join(" ").toLowerCase();
  if (/pruned|rate limit|too many requests|\b429\b/.test(texto)) return false;
  return /block range|range (is )?too (large|wide|big)|range limit|exceed|more than \d+ (results|logs|blocks)|too many (results|logs|blocks)|response size|query returned more|limited to|maximum .*block|up to a? ?\d+ block/.test(
    texto,
  );
}

/** Corta [de, ate] em pedaços de até `tamanho` blocos. */
export function dividirEmFaixas(de: bigint, ate: bigint, tamanho: bigint): [bigint, bigint][] {
  if (tamanho < 1n) throw new RangeError("o tamanho da faixa precisa ser pelo menos 1");
  const faixas: [bigint, bigint][] = [];
  for (let inicio = de; inicio <= ate; inicio += tamanho) {
    const fim = inicio + tamanho - 1n;
    faixas.push([inicio, fim < ate ? fim : ate]);
  }
  return faixas;
}

function endereco(valor: unknown, campo: string): Endereco | null {
  if (typeof valor !== "string") throw new ErroDeLeitura(`log sem o campo ${campo}`, { codigo: "RESPOSTA_INVALIDA" });
  return enderecoOuNull(valor);
}

function quantidade(valor: unknown, campo: string): string {
  if (typeof valor !== "bigint") throw new ErroDeLeitura(`log sem o campo ${campo}`, { codigo: "RESPOSTA_INVALIDA" });
  return valor.toString();
}

/**
 * Log decodificado -> evento no formato da seção 6.2. Devolve `null` se não for um evento
 * do extrato ou se o log ainda não estiver num bloco.
 * Endereços em minúsculas; o endereço zero vira `null`; a quantidade vira texto.
 */
export function logParaEvento(log: LogLido, timestamp: number): Evento | null {
  if (log.blockNumber === null || log.logIndex === null || log.transactionHash === null) return null;
  const txHash = normalizarEndereco(log.transactionHash);
  const comum = {
    id: `${txHash}:${log.logIndex}`,
    bloco: Number(log.blockNumber),
    logIndex: log.logIndex,
    timestamp,
    txHash,
  };
  const a = nomeados(log.args);
  switch (log.eventName) {
    case "Transfer":
      return {
        ...comum,
        tipo: "TRANSFERENCIA",
        de: endereco(a["from"], "from"),
        para: endereco(a["to"], "to"),
        quantidade: quantidade(a["value"], "value"),
      };
    case "Emissao":
      return {
        ...comum,
        tipo: "EMISSAO",
        de: null,
        para: endereco(a["para"], "para"),
        quantidade: quantidade(a["qtd"], "qtd"),
        extra: { refPagamento: typeof a["refPagamento"] === "string" ? a["refPagamento"] : "" },
      };
    case "Resgate":
      return {
        ...comum,
        tipo: "RESGATE",
        de: endereco(a["carteira"], "carteira"),
        para: null,
        quantidade: quantidade(a["qtd"], "qtd"),
      };
    case "Bloqueio":
      return {
        ...comum,
        tipo: "BLOQUEIO",
        de: null,
        para: endereco(a["carteira"], "carteira"),
        quantidade: "0",
        extra: { motivo: typeof a["motivo"] === "string" ? a["motivo"] : "" },
      };
    case "Desbloqueio":
      return { ...comum, tipo: "DESBLOQUEIO", de: null, para: endereco(a["carteira"], "carteira"), quantidade: "0" };
    default:
      return null;
  }
}

/** Junta o que já se tinha com uma leitura nova, sem duplicar e em ordem. */
export function juntarEventos(antigos: readonly Evento[], novos: readonly Evento[]): Evento[] {
  return organizarEventos([...antigos, ...novos]).unicos;
}

/**
 * Lê os eventos do CotaToken de `deBloco` até `ateBloco` (ou até o último bloco confirmado,
 * o que for menor).
 *
 * - Em faixas, porque RPC público limita o tamanho da consulta. Faixa recusada por ser grande
 *   demais é dividida ao meio; qualquer outra falha vira erro na hora, sem insistir.
 * - O viem guarda o número do bloco atual por 4 segundos. Num script que lê logo depois de
 *   enviar transações, criar o cliente com `cacheTime: 0`.
 * - Por padrão, só até o bloco finalizado (ADR 0026). No Anvil, usar `confirmacoes: 0`.
 * - Id de cada evento: `txHash:logIndex`. Log repetido ou removido não entra.
 * - Falha de rede vira `ErroDeLeitura`. Lista vazia quer dizer que não há eventos.
 */
export async function lerEventos(
  cliente: ClienteLeitura,
  contratos: { cotaToken: Endereco },
  deBloco: bigint,
  ateBloco?: bigint,
  opcoes: OpcoesLeitura = {},
): Promise<LeituraDeEventos> {
  const confirmacoes = opcoes.confirmacoes ?? "finalizado";
  const margem = BigInt(opcoes.margemSemFinalizado ?? MARGEM_SEM_FINALIZADO_PADRAO);
  const tamanhoFaixa = opcoes.tamanhoFaixa ?? TAMANHO_FAIXA_PADRAO;
  const faixaMinima = opcoes.faixaMinima ?? FAIXA_MINIMA_PADRAO;
  if (faixaMinima < 1n) throw new RangeError("a faixa mínima precisa ser pelo menos 1");

  let blocoAtual: bigint;
  try {
    blocoAtual = await cliente.getBlockNumber();
  } catch (causa) {
    throw new ErroDeLeitura("não foi possível consultar o bloco atual da rede", { cause: causa });
  }
  // Bloco finalizado. RPC que não aceita a etiqueta (ou falha nela) cai na margem fixa.
  let blocoSeguro = blocoAtual - margem;
  let origemDoBlocoSeguro: OrigemDoBlocoSeguro = "MARGEM";
  try {
    const finalizado = (await cliente.getBlock({ blockTag: "finalized" })).number;
    if (finalizado !== null) {
      blocoSeguro = finalizado;
      origemDoBlocoSeguro = "FINALIZADO";
    }
  } catch {
    // fica com a margem fixa, e quem chamou fica sabendo por `origemDoBlocoSeguro`
  }
  if (blocoSeguro < -1n) blocoSeguro = -1n;

  const confirmado = confirmacoes === "finalizado" ? blocoSeguro : blocoAtual - BigInt(confirmacoes);
  const fim = ateBloco !== undefined && ateBloco < confirmado ? ateBloco : confirmado;

  async function lerFaixa(de: bigint, ate: bigint): Promise<LogLido[]> {
    try {
      return [
        ...(await cliente.getLogs({
          address: contratos.cotaToken,
          events: ABI_EVENTOS_COTA_TOKEN,
          fromBlock: de,
          toBlock: ate,
          strict: true,
        })),
      ];
    } catch (causa) {
      const tamanho = ate - de + 1n;
      if (tamanho <= faixaMinima || !pareceLimiteDeFaixa(causa)) {
        throw new ErroDeLeitura(`o RPC não respondeu a leitura dos blocos ${de} a ${ate}`, { cause: causa });
      }
      const meio = de + tamanho / 2n - 1n;
      return [...(await lerFaixa(de, meio)), ...(await lerFaixa(meio + 1n, ate))];
    }
  }

  const horas = new Map<bigint, number>();
  async function horaDoBloco(bloco: bigint): Promise<number> {
    const conhecida = horas.get(bloco);
    if (conhecida !== undefined) return conhecida;
    try {
      const hora = Number((await cliente.getBlock({ blockNumber: bloco })).timestamp);
      horas.set(bloco, hora);
      return hora;
    } catch (causa) {
      throw new ErroDeLeitura(`não foi possível consultar a hora do bloco ${bloco}`, { cause: causa });
    }
  }

  const eventos: Evento[] = [];
  const dePapel = new Map<string, EventoDePapel>();
  for (const [de, ate] of dividirEmFaixas(deBloco, fim, tamanhoFaixa)) {
    for (const log of await lerFaixa(de, ate)) {
      if (log.removed === true || log.blockNumber === null) continue;
      if (log.blockNumber < de || log.blockNumber > ate) continue; // RPC devolveu fora do pedido
      if (log.eventName === "RoleGranted" || log.eventName === "RoleRevoked") {
        const papel = nomeados(log.args)["role"];
        const conta = nomeados(log.args)["account"];
        if (typeof papel !== "string" || typeof conta !== "string" || log.logIndex === null || log.transactionHash === null) {
          throw new ErroDeLeitura(`log de papel malformado no bloco ${log.blockNumber}`, { codigo: "RESPOSTA_INVALIDA" });
        }
        const txHash = normalizarEndereco(log.transactionHash);
        const id = `${txHash}:${log.logIndex}`;
        dePapel.set(id, {
          id,
          tipo: log.eventName === "RoleGranted" ? "CONCEDIDO" : "REVOGADO",
          papel: papel.toLowerCase(),
          conta: normalizarEndereco(conta),
          bloco: Number(log.blockNumber),
          logIndex: log.logIndex,
          txHash,
        });
        continue;
      }
      const hora =
        log.blockTimestamp !== undefined && log.blockTimestamp !== null
          ? Number(log.blockTimestamp)
          : await horaDoBloco(log.blockNumber);
      const evento = logParaEvento(log, hora);
      if (evento !== null) eventos.push(evento);
    }
  }

  return {
    eventos: juntarEventos([], eventos),
    eventosDePapel: [...dePapel.values()].sort((a, b) => a.bloco - b.bloco || a.logIndex - b.logIndex),
    deBloco: Number(deBloco),
    ateBloco: Number(fim < deBloco ? deBloco - 1n : fim),
    blocoAtual: Number(blocoAtual),
    blocoSeguro: Number(blocoSeguro),
    origemDoBlocoSeguro,
  };
}
