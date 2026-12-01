// Tradutor: eventos -> frases da linha do tempo de UMA carteira (seções 4.1, 4.9 e 6.2).
// Devolve chave de mensagem + parâmetros, nunca a frase pronta: o texto mora nos catálogos
// (pt, en, es) e os números e as datas são formatados pelo site com Intl.
import { DECIMALS } from "./constantes";
import {
  ENDERECO_ZERO,
  enderecoOuNull,
  montarMovimentos,
  normalizarEndereco,
  temReferencia,
  type Movimento,
} from "./movimentos";
import type { ComplementoDaFrase, Endereco, Evento, FraseTraduzida, Selo, TentativaRecusada } from "./tipos";

/** Todas as chaves que o tradutor pode devolver. Cada uma precisa existir nos catálogos. */
export const CHAVES = {
  EMISSAO_RECEBIDA: "evento.emissao.recebida",
  EMISSAO_SEM_REFERENCIA: "evento.emissao.semReferencia",
  EMISSAO_SEM_MOVIMENTACAO: "evento.emissao.semMovimentacao",
  TRANSFERENCIA_ENVIADA: "evento.transferencia.enviada",
  TRANSFERENCIA_RECEBIDA: "evento.transferencia.recebida",
  TRANSFERENCIA_PARA_SI_MESMA: "evento.transferencia.paraSiMesma",
  BLOQUEIO_COM_MOTIVO: "evento.bloqueio.comMotivo",
  BLOQUEIO_SEM_MOTIVO: "evento.bloqueio.semMotivo",
  DESBLOQUEIO: "evento.desbloqueio.feito",
  RESGATE: "evento.resgate.feito",
  RESGATE_SEM_MOVIMENTACAO: "evento.resgate.semMovimentacao",
  // Tentativas recusadas por bloqueio (não deixam evento; vêm da lista do script de setup)
  TENTATIVA_SUA_CARTEIRA_BLOQUEADA: "evento.tentativa.suaCarteiraBloqueada",
  TENTATIVA_DESTINO_BLOQUEADO: "evento.tentativa.destinoBloqueado",
  TENTATIVA_RECEBIMENTO_RECUSADO: "evento.tentativa.recebimentoRecusado",
  TENTATIVA_ORIGEM_BLOQUEADA: "evento.tentativa.origemBloqueada",
  TENTATIVA_EMISSAO_RECUSADA: "evento.tentativa.emissaoRecusada",
  TENTATIVA_RESGATE_RECUSADO: "evento.tentativa.resgateRecusado",
} as const;

/**
 * Chaves dos complementos: partes da frase com selo próprio (ADR 0014).
 * A frase principal diz o fato que o contrato garante; o complemento diz o que a gestora
 * informou (🟡) ou o que ficou faltando (⚠️).
 */
export const CHAVES_DE_COMPLEMENTO = {
  REFERENCIA_INFORMADA: "evento.complemento.referenciaInformada",
  REFERENCIA_AUSENTE: "evento.complemento.referenciaAusente",
  MOTIVO_DO_BLOQUEIO: "evento.complemento.motivoDoBloqueio",
  MOTIVO_AUSENTE: "evento.complemento.motivoAusente",
} as const;

export type ContextoTraducao = {
  /** A carteira dona do extrato: é o "você" das frases. */
  carteira: string;
  /** Endereço do explorador, ex.: "https://sepolia.etherscan.io". */
  explorador: string;
  /** Casas decimais da cota. Padrão: 6. */
  decimals?: number;
  /**
   * Tentativas recusadas por bloqueio (`cache.tentativasRecusadas`). Entram na linha do tempo
   * pelo bloco, com o selo INFORMADO: a página não as descobre sozinha, quem informa é a lista
   * publicada pelo script de setup, e o link leva à transação recusada no explorador.
   */
  tentativasRecusadas?: readonly TentativaRecusada[];
};

/**
 * Unidades mínimas -> quantidade de cotas em texto, exata, com ponto decimal e sem zeros
 * sobrando: 100000000 -> "100"; 1176470589 -> "1176.470589". O site formata com Intl.
 */
export function unidadesParaCotas(unidades: bigint, decimals: number = DECIMALS): string {
  const sinal = unidades < 0n ? "-" : "";
  const valor = unidades < 0n ? -unidades : unidades;
  const base = 10n ** BigInt(decimals);
  const fracao = (valor % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${sinal}${valor / base}${fracao === "" ? "" : `.${fracao}`}`;
}

/**
 * Quantidade de cotas em texto ("1176.470589") -> texto no formato do idioma ("1.176,470589"),
 * sem passar por ponto flutuante: a parte inteira vai para o Intl como BigInt e as casas
 * decimais são copiadas como estão.
 */
export function formatarCotas(quantidade: string, idioma: string): string {
  const m = quantidade.match(/^(-?)(\d+)(?:\.(\d+))?$/);
  if (!m) return quantidade;
  const inteiro = new Intl.NumberFormat(idioma).format(BigInt(m[2]!));
  if (m[3] === undefined) return `${m[1]}${inteiro}`;
  const virgula = new Intl.NumberFormat(idioma).formatToParts(1.5).find((p) => p.type === "decimal")?.value ?? ".";
  return `${m[1]}${inteiro}${virgula}${m[3]}`;
}

/** Parâmetros que são quantidade de cotas. */
const PARAMS_DE_COTAS = ["quantidade", "saldoDepois"] as const;

/**
 * Prepara os `params` de uma frase para o catálogo (next-intl):
 * - `quantidade` e `saldoDepois` saem formatados no idioma, exatos (`formatarCotas`);
 * - entra `n`, um número usado SÓ para o catálogo escolher singular ou plural.
 * O catálogo escreve `{n, plural, one {{quantidade} cota} other {{quantidade} cotas}}`.
 * Não usar `{quantidade, plural, ... #}`: o "#" converte para ponto flutuante e arredonda para 3 casas.
 */
export function paramsParaTela(params: Readonly<Record<string, string>>, idioma: string): Record<string, string | number> {
  const saida: Record<string, string | number> = { ...params };
  for (const nome of PARAMS_DE_COTAS) {
    const valor = params[nome];
    if (valor !== undefined) saida[nome] = formatarCotas(valor, idioma);
  }
  if (params["quantidade"] !== undefined) saida["n"] = Number(params["quantidade"]);
  return saida;
}

type Bruto = FraseTraduzida["bruto"][number];

/** Campos do log, com o nome que têm no contrato, e o trecho da frase que cada um explica. */
function brutoDoLog(log: Evento, voce: Endereco, params: Record<string, string>): Bruto[] {
  const parte = (endereco: string | null | undefined) => {
    const normal = enderecoOuNull(endereco);
    if (normal === null) return "";
    if (normal === voce) return "voce";
    return "contraparte" in params ? "contraparte" : "";
  };
  // Campo ausente ou endereço zero aparece como o endereço zero, que é o que está no log.
  const mostrar = (endereco: string | null | undefined) => enderecoOuNull(endereco) ?? ENDERECO_ZERO;
  const seExiste = (nome: string) => (nome in params ? nome : "");
  switch (log.tipo) {
    case "TRANSFERENCIA":
      return [
        { campo: "Transfer.from", valor: mostrar(log.de), trecho: parte(log.de) },
        { campo: "Transfer.to", valor: mostrar(log.para), trecho: parte(log.para) },
        { campo: "Transfer.value", valor: log.quantidade, trecho: seExiste("quantidade") },
      ];
    case "EMISSAO":
      return [
        { campo: "Emissao.para", valor: enderecoOuNull(log.para) ?? "", trecho: parte(log.para) },
        { campo: "Emissao.qtd", valor: log.quantidade, trecho: seExiste("quantidade") },
        // Nenhuma frase do catálogo mostra a referência: o campo aparece no registro bruto, sem trecho.
        { campo: "Emissao.refPagamento", valor: log.extra?.["refPagamento"] ?? "", trecho: "" },
      ];
    case "RESGATE": {
      const carteira = log.de ?? log.para;
      return [
        { campo: "Resgate.carteira", valor: enderecoOuNull(carteira) ?? "", trecho: parte(carteira) },
        { campo: "Resgate.qtd", valor: log.quantidade, trecho: seExiste("quantidade") },
      ];
    }
    case "BLOQUEIO": {
      const carteira = log.para ?? log.de;
      return [
        { campo: "Bloqueio.carteira", valor: enderecoOuNull(carteira) ?? "", trecho: parte(carteira) },
        { campo: "Bloqueio.motivo", valor: log.extra?.["motivo"] ?? "", trecho: seExiste("motivo") },
      ];
    }
    case "DESBLOQUEIO": {
      const carteira = log.para ?? log.de;
      return [
        { campo: "Desbloqueio.carteira", valor: enderecoOuNull(carteira) ?? "", trecho: parte(carteira) },
      ];
    }
  }
}

type Escolha = { chave: string; selo: Selo; params: Record<string, string>; complementos?: ComplementoDaFrase[] };

function escolher(m: Movimento, voce: Endereco): Escolha {
  switch (m.tipo) {
    case "EMISSAO": {
      if (m.transfer === null) return { chave: CHAVES.EMISSAO_SEM_MOVIMENTACAO, selo: "NAO_CONFIRMADO", params: {} };
      const ref = m.proprio?.extra?.["refPagamento"];
      // As cotas chegaram: isso o contrato garante (✅). A referência de pagamento é o que a
      // gestora escreveu (🟡), e o registro não comprova que houve pagamento (seção 3.3).
      if (temReferencia(ref)) {
        return {
          chave: CHAVES.EMISSAO_RECEBIDA,
          selo: "COMPROVADO",
          params: { refPagamento: ref! },
          complementos: [{ chave: CHAVES_DE_COMPLEMENTO.REFERENCIA_INFORMADA, params: { refPagamento: ref! }, selo: "INFORMADO" }],
        };
      }
      return {
        chave: CHAVES.EMISSAO_SEM_REFERENCIA,
        selo: "COMPROVADO",
        params: {},
        complementos: [{ chave: CHAVES_DE_COMPLEMENTO.REFERENCIA_AUSENTE, params: {}, selo: "NAO_CONFIRMADO" }],
      };
    }
    case "RESGATE":
      return m.transfer === null
        ? { chave: CHAVES.RESGATE_SEM_MOVIMENTACAO, selo: "NAO_CONFIRMADO", params: {} }
        : { chave: CHAVES.RESGATE, selo: "COMPROVADO", params: {} };
    case "TRANSFERENCIA":
      if (m.de === voce && m.para === voce) {
        return { chave: CHAVES.TRANSFERENCIA_PARA_SI_MESMA, selo: "COMPROVADO", params: {} };
      }
      return m.de === voce
        ? { chave: CHAVES.TRANSFERENCIA_ENVIADA, selo: "COMPROVADO", params: { contraparte: m.para ?? ENDERECO_ZERO } }
        : { chave: CHAVES.TRANSFERENCIA_RECEBIDA, selo: "COMPROVADO", params: { contraparte: m.de ?? ENDERECO_ZERO } };
    case "BLOQUEIO": {
      const motivo = m.extra["motivo"]?.trim() ?? "";
      // O bloqueio o contrato garante (✅). O motivo é o que a gestora escreveu (🟡), ou falta (⚠️).
      return motivo === ""
        ? {
            chave: CHAVES.BLOQUEIO_SEM_MOTIVO,
            selo: "COMPROVADO",
            params: {},
            complementos: [{ chave: CHAVES_DE_COMPLEMENTO.MOTIVO_AUSENTE, params: {}, selo: "NAO_CONFIRMADO" }],
          }
        : {
            chave: CHAVES.BLOQUEIO_COM_MOTIVO,
            selo: "COMPROVADO",
            params: { motivo },
            complementos: [{ chave: CHAVES_DE_COMPLEMENTO.MOTIVO_DO_BLOQUEIO, params: { motivo }, selo: "INFORMADO" }],
          };
    }
    case "DESBLOQUEIO":
      return { chave: CHAVES.DESBLOQUEIO, selo: "COMPROVADO", params: {} };
  }
}

function datas(timestamp: number): { data: string; dataHora: string } {
  // Evento sem hora válida não derruba a linha do tempo: a data fica vazia.
  const instante = new Date(timestamp * 1000);
  const dataHora = Number.isNaN(instante.getTime()) ? "" : instante.toISOString().slice(0, 19) + "Z";
  return { data: dataHora.slice(0, 10), dataHora };
}

/** Frase de uma tentativa recusada, vista pela carteira `voce`. `null` se ela não participa. */
function fraseDaTentativa(
  t: TentativaRecusada,
  voce: Endereco,
  saldo: bigint,
  explorador: string,
  decimals: number,
): FraseTraduzida | null {
  const de = enderecoOuNull(t.de);
  const para = enderecoOuNull(t.para);
  const bloqueada = enderecoOuNull(t.carteira);
  if (de !== voce && para !== voce) return null;
  if (typeof t.quantidade !== "string" || !/^\d+$/.test(t.quantidade)) return null;

  let chave: string;
  let contraparte: Endereco | null;
  if (de === voce) {
    contraparte = para;
    if (para === null) chave = CHAVES.TENTATIVA_RESGATE_RECUSADO;
    else chave = bloqueada === voce ? CHAVES.TENTATIVA_SUA_CARTEIRA_BLOQUEADA : CHAVES.TENTATIVA_DESTINO_BLOQUEADO;
  } else {
    contraparte = de;
    if (de === null) chave = CHAVES.TENTATIVA_EMISSAO_RECUSADA;
    else chave = bloqueada === voce ? CHAVES.TENTATIVA_RECEBIMENTO_RECUSADO : CHAVES.TENTATIVA_ORIGEM_BLOQUEADA;
  }

  const params: Record<string, string> = {
    ...datas(t.timestamp),
    quantidade: unidadesParaCotas(BigInt(t.quantidade), decimals),
    saldoDepois: unidadesParaCotas(saldo, decimals),
    ...(contraparte === null ? {} : { contraparte }),
  };
  const parte = (endereco: Endereco | null) =>
    endereco === null ? "" : endereco === voce ? "voce" : "contraparte" in params ? "contraparte" : "";
  return {
    eventoId: t.txHash,
    chave,
    params,
    selo: "INFORMADO",
    linkProva: `${explorador}/tx/${t.txHash}`,
    bruto: [
      { campo: "tentativa.de", valor: de ?? ENDERECO_ZERO, trecho: parte(de) },
      { campo: "tentativa.para", valor: para ?? ENDERECO_ZERO, trecho: parte(para) },
      { campo: "tentativa.quantidade", valor: t.quantidade, trecho: "quantidade" },
      { campo: "tentativa.motivo", valor: t.motivo, trecho: "" },
      { campo: "tentativa.fonte", valor: t.fonte, trecho: "" },
      { campo: "timestamp", valor: String(t.timestamp), trecho: "data" },
      { campo: "bloco", valor: String(t.bloco), trecho: "" },
      { campo: "txHash", valor: t.txHash, trecho: "" },
    ],
  };
}

/**
 * Monta a linha do tempo da carteira, do evento mais antigo para o mais novo.
 *
 * - Emissão e resgate viram UMA frase, mesmo sendo dois logs. `eventoId` é o id do evento próprio.
 * - Evento repetido aparece uma vez. Transfer de valor zero não aparece.
 * - Com `contexto.tentativasRecusadas`, cada tentativa recusada da carteira entra depois dos
 *   eventos do bloco dela, sem mexer no saldo. Tentativa sem bloco não entra (fica só nas anomalias).
 * - `params`: `data` (AAAA-MM-DD, UTC), `dataHora` (ISO, UTC), `quantidade` e `saldoDepois`
 *   (cotas, em texto exato) e, conforme a frase, `contraparte`, `motivo` e `refPagamento`.
 *   Para mostrar a data no fuso de quem lê, formatar `dataHora` com Intl (a `data` é UTC).
 *   Antes de entregar ao catálogo, passar por `paramsParaTela`.
 * - `selo` é o do fato principal. O que a gestora informou ou o que faltou vem em
 *   `complementos`, cada parte com a própria chave, os próprios parâmetros e o próprio selo.
 * - `bruto[].trecho`: nome do parâmetro que aquele campo explica, "voce" para a própria
 *   carteira, ou "" quando o campo não aparece na frase.
 */
export function traduzir(eventos: readonly Evento[], contexto: ContextoTraducao): FraseTraduzida[] {
  const voce = normalizarEndereco(contexto.carteira);
  const explorador = contexto.explorador.replace(/\/+$/, "");
  const decimals = contexto.decimals ?? DECIMALS;

  // Tentativas recusadas: uma por transação, em ordem de bloco.
  const tentativas = [
    ...new Map(
      (contexto.tentativasRecusadas ?? [])
        .filter((t) => Number.isSafeInteger(t.bloco))
        .map((t) => [t.txHash.toLowerCase(), t] as const),
    ).values(),
  ].sort((a, b) => a.bloco - b.bloco || (a.txHash < b.txHash ? -1 : 1));
  let proxima = 0;

  const frases: FraseTraduzida[] = [];
  let saldo = 0n;
  const tentativasAte = (bloco: number) => {
    for (; proxima < tentativas.length && tentativas[proxima]!.bloco <= bloco; proxima++) {
      const frase = fraseDaTentativa(tentativas[proxima]!, voce, saldo, explorador, decimals);
      if (frase !== null) frases.push(frase);
    }
  };

  for (const m of montarMovimentos(eventos)) {
    tentativasAte(m.bloco - 1);
    if (m.de !== voce && m.para !== voce) continue;
    if (m.transfer !== null) {
      if (m.quantidade === 0n) continue;
      if (m.de === voce) saldo -= m.quantidade;
      if (m.para === voce) saldo += m.quantidade;
    }

    const { chave, selo, params: proprios, complementos } = escolher(m, voce);
    const params: Record<string, string> = { ...datas(m.timestamp), ...proprios };
    if (m.tipo !== "BLOQUEIO" && m.tipo !== "DESBLOQUEIO") {
      params["quantidade"] = unidadesParaCotas(m.quantidade, decimals);
      params["saldoDepois"] = unidadesParaCotas(saldo, decimals);
    }

    const logs = [m.transfer, m.proprio].filter((l): l is Evento => l !== null);
    frases.push({
      eventoId: m.id,
      chave,
      params,
      selo,
      linkProva: `${explorador}/tx/${m.txHash}`,
      bruto: [
        ...logs.flatMap((l) => brutoDoLog(l, voce, params)),
        { campo: "timestamp", valor: String(m.timestamp), trecho: "data" },
        { campo: "bloco", valor: String(m.bloco), trecho: "" },
        { campo: "txHash", valor: m.txHash, trecho: "" },
      ],
      ...(complementos ? { complementos } : {}),
    });
  }
  tentativasAte(Number.MAX_SAFE_INTEGER);
  return frases;
}
