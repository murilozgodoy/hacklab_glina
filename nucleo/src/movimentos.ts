// Base do motor de dados: organiza a lista de eventos (seção 6.2) e junta os logs que
// contam o mesmo fato. Funções puras: rodam no Node e no navegador, sem rede.
//
// Convenções da lista de eventos (um item por log, como na rede):
//   - TRANSFERENCIA é o log Transfer do ERC-20. `de: null` é o endereço zero (cotas criadas)
//     e `para: null` é o endereço zero (cotas queimadas). SÓ ELE MEXE NO SALDO.
//   - EMISSAO e RESGATE são os eventos próprios do contrato. Vêm logo depois do Transfer da
//     mesma transação: Transfer no logIndex k, evento próprio no k+1 (ADR 0023).
//   - BLOQUEIO e DESBLOQUEIO trazem a carteira em `para` e a quantidade "0".
//   - Endereços são comparados em minúsculas.
import type { Endereco, Evento, TipoEvento } from "./tipos";

export const ENDERECO_ZERO = "0x0000000000000000000000000000000000000000" as Endereco;

export function normalizarEndereco(endereco: string): Endereco {
  return endereco.toLowerCase() as Endereco;
}

/** Endereço em minúsculas; `null` para vazio ou para o endereço zero. */
export function enderecoOuNull(endereco: string | null | undefined): Endereco | null {
  if (endereco === null || endereco === undefined || endereco === "") return null;
  const normal = normalizarEndereco(endereco);
  return normal === ENDERECO_ZERO ? null : normal;
}

/** Quantidade do evento como BigInt. Só aceita inteiro em texto, em unidades mínimas. */
export function lerQuantidade(evento: Evento): bigint {
  const q: unknown = evento.quantidade;
  if (typeof q !== "string" || !/^\d+$/.test(q)) {
    throw new Error(
      `quantidade inválida no evento ${evento.id}: ${String(q)} (esperado: inteiro em texto, em unidades mínimas)`,
    );
  }
  return BigInt(q);
}

/** Referência de pagamento presente: existe e não é só zeros (0x0 quer dizer ausente). */
export function temReferencia(ref: string | undefined): boolean {
  return ref !== undefined && !/^(0x)?0*$/i.test(ref.trim());
}

/** Ordem da linha do tempo: bloco, depois logIndex. */
export function compararOrdem(a: Evento, b: Evento): number {
  return a.bloco - b.bloco || a.logIndex - b.logIndex || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export type Duplicado = { evento: Evento; ocorrencias: number; conteudoIgual: boolean };

function assinatura(e: Evento): string {
  const extra = Object.entries(e.extra ?? {}).sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify([
    e.tipo,
    e.bloco,
    e.logIndex,
    e.txHash.toLowerCase(),
    enderecoOuNull(e.de),
    enderecoOuNull(e.para),
    e.quantidade,
    e.timestamp,
    extra,
  ]);
}

/**
 * Tira os eventos repetidos (mesmo id) e ordena. Diz também quais vieram repetidos.
 * Se as cópias de um id divergem no conteúdo, fica sempre a mesma, seja qual for a ordem de
 * entrada, e `conteudoIgual` vem `false`: é sinal de reorganização da rede ou de dado adulterado.
 */
export function organizarEventos(eventos: readonly Evento[]): { unicos: Evento[]; duplicados: Duplicado[] } {
  const porId = new Map<string, Duplicado>();
  for (const evento of eventos) {
    const id = evento.id.toLowerCase();
    const visto = porId.get(id);
    if (visto === undefined) {
      porId.set(id, { evento, ocorrencias: 1, conteudoIgual: true });
    } else {
      visto.ocorrencias++;
      const nova = assinatura(evento);
      const atual = assinatura(visto.evento);
      if (nova !== atual) {
        visto.conteudoIgual = false;
        if (nova < atual) visto.evento = evento; // escolha fixa, para o resultado não depender da ordem
      }
    }
  }
  const todos = [...porId.values()].sort((a, b) => compararOrdem(a.evento, b.evento));
  return { unicos: todos.map((d) => d.evento), duplicados: todos.filter((d) => d.ocorrencias > 1) };
}

/**
 * Um fato da linha do tempo. Emissão e resgate juntam dois logs (Transfer + evento próprio).
 * `transfer === null` quer dizer que há o registro, mas a movimentação das cotas não apareceu.
 */
export type Movimento = {
  /** Id do evento próprio, quando existe; senão, o do Transfer. */
  id: string;
  tipo: TipoEvento;
  /** Posição do primeiro log do movimento. */
  bloco: number;
  logIndex: number;
  timestamp: number;
  txHash: Endereco;
  de: Endereco | null;
  para: Endereco | null;
  quantidade: bigint;
  extra: Record<string, string>;
  /** O log Transfer: é o que mexe no saldo. */
  transfer: Evento | null;
  /** O log Emissao, Resgate, Bloqueio ou Desbloqueio. */
  proprio: Evento | null;
};

function posicao(txHash: string, logIndex: number): string {
  return `${txHash.toLowerCase()}:${logIndex}`;
}

function ehOTransferDo(proprio: Evento, vizinho: Evento): boolean {
  if (vizinho.tipo !== "TRANSFERENCIA" || vizinho.bloco !== proprio.bloco) return false;
  if (lerQuantidade(vizinho) !== lerQuantidade(proprio)) return false;
  const de = enderecoOuNull(vizinho.de);
  const para = enderecoOuNull(vizinho.para);
  if (proprio.tipo === "EMISSAO") {
    return de === null && para !== null && para === enderecoOuNull(proprio.para);
  }
  const carteira = enderecoOuNull(proprio.de) ?? enderecoOuNull(proprio.para);
  return para === null && de !== null && de === carteira;
}

function doTransfer(transfer: Evento, proprio: Evento | null): Movimento {
  const de = enderecoOuNull(transfer.de);
  const para = enderecoOuNull(transfer.para);
  // Sem o evento próprio, cotas vindas do endereço zero ainda são uma emissão,
  // e cotas indo para o endereço zero ainda são um resgate.
  const tipo: TipoEvento =
    proprio?.tipo ??
    (de === null && para !== null ? "EMISSAO" : para === null && de !== null ? "RESGATE" : "TRANSFERENCIA");
  return {
    id: (proprio ?? transfer).id,
    tipo,
    bloco: transfer.bloco,
    logIndex: transfer.logIndex,
    timestamp: transfer.timestamp,
    txHash: transfer.txHash,
    de,
    para,
    quantidade: lerQuantidade(transfer),
    extra: proprio?.extra ?? {},
    transfer,
    proprio,
  };
}

function doProprio(proprio: Evento): Movimento {
  const de = enderecoOuNull(proprio.de);
  const para = enderecoOuNull(proprio.para);
  const comum = {
    id: proprio.id,
    tipo: proprio.tipo,
    bloco: proprio.bloco,
    logIndex: proprio.logIndex,
    timestamp: proprio.timestamp,
    txHash: proprio.txHash,
    extra: proprio.extra ?? {},
    transfer: null,
    proprio,
  };
  if (proprio.tipo === "EMISSAO") return { ...comum, de: null, para, quantidade: lerQuantidade(proprio) };
  if (proprio.tipo === "RESGATE") return { ...comum, de: de ?? para, para: null, quantidade: lerQuantidade(proprio) };
  return { ...comum, de: null, para: para ?? de, quantidade: 0n }; // bloqueio e desbloqueio
}

/**
 * Lista de eventos -> lista de movimentos, em ordem, sem repetição.
 * Junta o Transfer (logIndex k) com o Emissao ou Resgate vizinho (k+1) da mesma transação,
 * desde que a carteira e a quantidade sejam as mesmas.
 */
export function montarMovimentos(eventos: readonly Evento[]): Movimento[] {
  const { unicos } = organizarEventos(eventos);
  const porPosicao = new Map<string, Evento>();
  for (const e of unicos) porPosicao.set(posicao(e.txHash, e.logIndex), e);

  const proprioDoTransfer = new Map<Evento, Evento>();
  const jaJuntados = new Set<Evento>();
  for (const proprio of unicos) {
    if (proprio.tipo !== "EMISSAO" && proprio.tipo !== "RESGATE") continue;
    const vizinho = porPosicao.get(posicao(proprio.txHash, proprio.logIndex - 1));
    if (vizinho !== undefined && ehOTransferDo(proprio, vizinho)) {
      proprioDoTransfer.set(vizinho, proprio);
      jaJuntados.add(proprio);
    }
  }

  const movimentos: Movimento[] = [];
  for (const e of unicos) {
    if (jaJuntados.has(e)) continue;
    movimentos.push(
      e.tipo === "TRANSFERENCIA" ? doTransfer(e, proprioDoTransfer.get(e) ?? null) : doProprio(e),
    );
  }
  return movimentos;
}
