// Tradutor: eventos -> frases da linha do tempo de UMA carteira (seções 4.1, 4.9 e 6.2).
// Devolve chave de mensagem + parâmetros, nunca a frase pronta: o texto mora nos catálogos
// (pt, en, es) e os números e as datas são formatados pelo site com Intl.
import { DECIMALS } from "./constantes";
import {
  ENDERECO_ZERO,
  montarMovimentos,
  normalizarEndereco,
  temReferencia,
  type Movimento,
} from "./movimentos";
import type { Endereco, Evento, FraseTraduzida, Selo } from "./tipos";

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
} as const;

export type ContextoTraducao = {
  /** A carteira dona do extrato: é o "você" das frases. */
  carteira: string;
  /** Endereço do explorador, ex.: "https://sepolia.etherscan.io". */
  explorador: string;
  /** Casas decimais da cota. Padrão: 6. */
  decimals?: number;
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

type Bruto = FraseTraduzida["bruto"][number];

/** Campos do log, com o nome que têm no contrato, e o trecho da frase que cada um explica. */
function brutoDoLog(log: Evento, voce: Endereco, params: Record<string, string>): Bruto[] {
  const parte = (endereco: string | null) => {
    if (endereco === null) return "";
    if (normalizarEndereco(endereco) === voce) return "voce";
    return "contraparte" in params ? "contraparte" : "";
  };
  const seExiste = (nome: string) => (nome in params ? nome : "");
  switch (log.tipo) {
    case "TRANSFERENCIA":
      return [
        { campo: "Transfer.from", valor: log.de === null ? ENDERECO_ZERO : normalizarEndereco(log.de), trecho: parte(log.de) },
        { campo: "Transfer.to", valor: log.para === null ? ENDERECO_ZERO : normalizarEndereco(log.para), trecho: parte(log.para) },
        { campo: "Transfer.value", valor: log.quantidade, trecho: seExiste("quantidade") },
      ];
    case "EMISSAO":
      return [
        { campo: "Emissao.para", valor: log.para === null ? "" : normalizarEndereco(log.para), trecho: parte(log.para) },
        { campo: "Emissao.qtd", valor: log.quantidade, trecho: seExiste("quantidade") },
        { campo: "Emissao.refPagamento", valor: log.extra?.["refPagamento"] ?? "", trecho: seExiste("refPagamento") },
      ];
    case "RESGATE": {
      const carteira = log.de ?? log.para;
      return [
        { campo: "Resgate.carteira", valor: carteira === null ? "" : normalizarEndereco(carteira), trecho: parte(carteira) },
        { campo: "Resgate.qtd", valor: log.quantidade, trecho: seExiste("quantidade") },
      ];
    }
    case "BLOQUEIO": {
      const carteira = log.para ?? log.de;
      return [
        { campo: "Bloqueio.carteira", valor: carteira === null ? "" : normalizarEndereco(carteira), trecho: parte(carteira) },
        { campo: "Bloqueio.motivo", valor: log.extra?.["motivo"] ?? "", trecho: seExiste("motivo") },
      ];
    }
    case "DESBLOQUEIO": {
      const carteira = log.para ?? log.de;
      return [
        { campo: "Desbloqueio.carteira", valor: carteira === null ? "" : normalizarEndereco(carteira), trecho: parte(carteira) },
      ];
    }
  }
}

function escolher(m: Movimento, voce: Endereco): { chave: string; selo: Selo; params: Record<string, string> } {
  switch (m.tipo) {
    case "EMISSAO": {
      if (m.transfer === null) return { chave: CHAVES.EMISSAO_SEM_MOVIMENTACAO, selo: "NAO_CONFIRMADO", params: {} };
      const ref = m.proprio?.extra?.["refPagamento"];
      if (temReferencia(ref)) {
        return { chave: CHAVES.EMISSAO_RECEBIDA, selo: "COMPROVADO", params: { refPagamento: ref! } };
      }
      return { chave: CHAVES.EMISSAO_SEM_REFERENCIA, selo: "NAO_CONFIRMADO", params: {} };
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
      return motivo === ""
        ? { chave: CHAVES.BLOQUEIO_SEM_MOTIVO, selo: "NAO_CONFIRMADO", params: {} }
        : { chave: CHAVES.BLOQUEIO_COM_MOTIVO, selo: "COMPROVADO", params: { motivo } };
    }
    case "DESBLOQUEIO":
      return { chave: CHAVES.DESBLOQUEIO, selo: "COMPROVADO", params: {} };
  }
}

/**
 * Monta a linha do tempo da carteira, do evento mais antigo para o mais novo.
 *
 * - Emissão e resgate viram UMA frase, mesmo sendo dois logs. `eventoId` é o id do evento próprio.
 * - Evento repetido aparece uma vez. Transfer de valor zero não aparece.
 * - `params`: `data` (AAAA-MM-DD, UTC), `dataHora` (ISO, UTC), `quantidade` e `saldoDepois`
 *   (cotas, em texto exato) e, conforme a frase, `contraparte`, `motivo` e `refPagamento`.
 * - `bruto[].trecho`: nome do parâmetro que aquele campo explica, "voce" para a própria
 *   carteira, ou "" quando o campo não aparece na frase.
 */
export function traduzir(eventos: readonly Evento[], contexto: ContextoTraducao): FraseTraduzida[] {
  const voce = normalizarEndereco(contexto.carteira);
  const explorador = contexto.explorador.replace(/\/+$/, "");
  const decimals = contexto.decimals ?? DECIMALS;

  const frases: FraseTraduzida[] = [];
  let saldo = 0n;
  for (const m of montarMovimentos(eventos)) {
    if (m.de !== voce && m.para !== voce) continue;
    if (m.transfer !== null) {
      if (m.quantidade === 0n) continue;
      if (m.de === voce) saldo -= m.quantidade;
      if (m.para === voce) saldo += m.quantidade;
    }

    const { chave, selo, params: proprios } = escolher(m, voce);
    const dataHora = new Date(m.timestamp * 1000).toISOString().slice(0, 19) + "Z";
    const params: Record<string, string> = { data: dataHora.slice(0, 10), dataHora, ...proprios };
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
    });
  }
  return frases;
}
