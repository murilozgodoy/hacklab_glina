// Links da tela /cota para o registro público (pedido do Gabriel, 01/12: toda informação que a tela
// mostra leva à sua comprovação). Funções puras, sem React: só montam endereços https do explorador
// que veio no cache (`cache.rede.explorador`). Sem explorador (rede local) ou com dado fora do
// formato, devolvem null e a tela não desenha o atalho (o componente NoRegistro também recusa).
import type { EventoDeValor } from "@hacklab/nucleo";

const ENDERECO = /^0x[0-9a-fA-F]{40}$/;
const TRANSACAO = /^0x[0-9a-fA-F]{64}$/;

/** Explorador (https, sem espaços) + caminho. Qualquer outra coisa: null. */
export function noExplorador(explorador: string, caminho: string): string | null {
  const base = explorador.trim().replace(/\/+$/, "");
  if (!/^https:\/\/[^\s/?#]+(\/[^\s?#]*)?$/i.test(base)) return null;
  return `${base}${caminho}`;
}

/** Página da carteira (todas as transações dela). */
export function linkDaCarteira(explorador: string, carteira: string): string | null {
  return ENDERECO.test(carteira) ? noExplorador(explorador, `/address/${carteira}`) : null;
}

/** Saldo: a página do contrato das cotas filtrada pela carteira. */
export function linkDoSaldo(explorador: string, cotaToken: string, carteira: string): string | null {
  if (!ENDERECO.test(cotaToken) || !ENDERECO.test(carteira)) return null;
  return noExplorador(explorador, `/token/${cotaToken}?a=${carteira}`);
}

/** Código verificado de um contrato. */
export function linkDoCodigo(explorador: string, contrato: string): string | null {
  return ENDERECO.test(contrato) ? noExplorador(explorador, `/address/${contrato}#code`) : null;
}

/** Lista de eventos de um contrato. */
export function linkDosEventos(explorador: string, contrato: string): string | null {
  return ENDERECO.test(contrato) ? noExplorador(explorador, `/address/${contrato}#events`) : null;
}

/** Um bloco (por exemplo, até onde a cópia leu). */
export function linkDoBloco(explorador: string, bloco: number): string | null {
  return Number.isSafeInteger(bloco) && bloco >= 0 ? noExplorador(explorador, `/block/${bloco}`) : null;
}

/** Uma transação. */
export function linkDaTransacao(explorador: string, txHash: string): string | null {
  return typeof txHash === "string" && TRANSACAO.test(txHash) ? noExplorador(explorador, `/tx/${txHash.toLowerCase()}`) : null;
}

/**
 * O preço e o câmbio em uso: a transação que publicou (ou corrigiu) aquela versão daquela foto,
 * de `cache.historicoValor`. Sem ela, a lista de eventos do contrato do valor.
 */
export function linkDaVersaoDoValor(
  explorador: string,
  valorCota: string,
  historico: readonly EventoDeValor[] | undefined,
  snapshotId: number,
  versao: number,
): string | null {
  const registro = historico?.find((v) => v.snapshotId === snapshotId && v.versao === versao);
  return (registro ? linkDaTransacao(explorador, registro.txHash) : null) ?? linkDosEventos(explorador, valorCota);
}

/** O estado "bloqueada" ou não: a transação do último bloqueio ou desbloqueio da carteira. */
export function linkDoUltimoBloqueio(
  frases: readonly { chave: string; linkProva: string }[],
): { tipo: "BLOQUEIO" | "DESBLOQUEIO"; href: string } | null {
  const ultima = [...frases]
    .reverse()
    .find((f) => f.chave.startsWith("evento.bloqueio.") || f.chave.startsWith("evento.desbloqueio."));
  if (ultima === undefined || !/^https:\/\//i.test(ultima.linkProva)) return null;
  return { tipo: ultima.chave.startsWith("evento.bloqueio.") ? "BLOQUEIO" : "DESBLOQUEIO", href: ultima.linkProva };
}
