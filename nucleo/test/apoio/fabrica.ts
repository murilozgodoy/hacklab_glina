// Fábrica de eventos falsos no formato da seção 6.2, para os testes do motor de dados.
// A lista tem UM ITEM POR LOG, como na rede:
//   emissão = TRANSFERENCIA (de: null) no logIndex k + EMISSAO no k+1, na mesma transação;
//   resgate = TRANSFERENCIA (para: null) no logIndex k + RESGATE no k+1 (ADR 0023).
import type { Endereco, Evento, EventoDeValor, TentativaRecusada } from "../../src/tipos";

export const MARIA = `0x${"a1".repeat(20)}` as Endereco;
export const JOAO = `0x${"b2".repeat(20)}` as Endereco;
export const ANA = `0x${"c3".repeat(20)}` as Endereco;
export const ESTRANHO = `0x${"e5".repeat(20)}` as Endereco;
export const REF = `0x${"7f".repeat(32)}`;
export const EXPLORADOR = "https://sepolia.etherscan.io";

/** 01/12/2026, 00h00 UTC. Cada bloco soma 12 segundos. */
export const T0 = 1796083200;

export function tx(n: number): Endereco {
  return `0x${n.toString(16).padStart(64, "0")}`;
}

/** Quantidade em unidades mínimas (decimals = 6), como texto. */
export function cotas(n: number | bigint): string {
  return (BigInt(n) * 1_000_000n).toString();
}

type Base = { tx: number; bloco: number; logIndex: number };

function base(b: Base) {
  const txHash = tx(b.tx);
  return {
    id: `${txHash}:${b.logIndex}`,
    bloco: b.bloco,
    logIndex: b.logIndex,
    timestamp: T0 + b.bloco * 12,
    txHash,
  };
}

export function logTransfer(
  b: Base & { de: Endereco | null; para: Endereco | null; quantidade: string },
): Evento {
  return { ...base(b), tipo: "TRANSFERENCIA", de: b.de, para: b.para, quantidade: b.quantidade };
}

export function logEmissao(b: Base & { para: Endereco; quantidade: string; ref?: string }): Evento {
  return {
    ...base(b),
    tipo: "EMISSAO",
    de: null,
    para: b.para,
    quantidade: b.quantidade,
    extra: { refPagamento: b.ref ?? `0x${"00".repeat(32)}` },
  };
}

export function logResgate(b: Base & { de: Endereco; quantidade: string }): Evento {
  return { ...base(b), tipo: "RESGATE", de: b.de, para: null, quantidade: b.quantidade };
}

/** Emissão como na rede: Transfer (k) e Emissao (k+1). */
export function emissao(b: Base & { para: Endereco; quantidade: string; ref?: string }): Evento[] {
  return [logTransfer({ ...b, de: null }), logEmissao({ ...b, logIndex: b.logIndex + 1 })];
}

/** Resgate como na rede: Transfer (k) e Resgate (k+1). */
export function resgate(b: Base & { de: Endereco; quantidade: string }): Evento[] {
  return [logTransfer({ ...b, para: null }), logResgate({ ...b, logIndex: b.logIndex + 1 })];
}

export function transferencia(
  b: Base & { de: Endereco; para: Endereco; quantidade: string },
): Evento {
  return logTransfer(b);
}

export function bloqueio(b: Base & { carteira: Endereco; motivo?: string }): Evento {
  return {
    ...base(b),
    tipo: "BLOQUEIO",
    de: null,
    para: b.carteira,
    quantidade: "0",
    extra: { motivo: b.motivo ?? "" },
  };
}

export function desbloqueio(b: Base & { carteira: Endereco }): Evento {
  return { ...base(b), tipo: "DESBLOQUEIO", de: null, para: b.carteira, quantidade: "0" };
}

/** Tentativa recusada por bloqueio (seção 6.2). `bloqueada` é a carteira que estava bloqueada. */
export function tentativa(b: {
  tx: number;
  bloco: number;
  de: Endereco | null;
  para: Endereco | null;
  quantidade: string;
  bloqueada: Endereco;
}): TentativaRecusada {
  return {
    txHash: tx(b.tx),
    bloco: b.bloco,
    timestamp: T0 + b.bloco * 12,
    de: b.de,
    para: b.para,
    quantidade: b.quantidade,
    carteira: b.bloqueada,
    motivo: "CARTEIRA_BLOQUEADA",
    fonte: "script de setup",
  };
}

/** Embaralha de forma fixa (sem sorteio), para testar que a ordem de entrada não importa. */
export function embaralhar<T>(lista: readonly T[]): T[] {
  const copia = [...lista].reverse();
  const meio = Math.floor(copia.length / 2);
  return [...copia.slice(meio), ...copia.slice(0, meio)];
}

/**
 * Publicação (versão 1) ou correção (versão 2 em diante) do valor da cota: EventoDeValor, seção 6.2.
 * Vem de outro contrato (ValorCota), mas divide o bloco e a sequência de logIndex com os eventos
 * do CotaToken. Padrão: cota a US$ 10,20 e dólar a R$ 5,00, ou seja, cada cota vale R$ 51,00.
 */
export function valorDaCota(b: {
  tx: number;
  bloco: number;
  logIndex: number;
  snapshotId?: number;
  versao?: number;
  dataISO?: string;
  preco?: string;
  cambio?: string;
  motivo?: string | null;
}): EventoDeValor {
  const versao = b.versao ?? 1;
  return {
    ...base(b),
    tipo: versao === 1 ? "PUBLICADO" : "CORRIGIDO",
    snapshotId: b.snapshotId ?? 1,
    versao,
    dataISO: b.dataISO ?? "2026-12-01",
    precoCotaUSD6: b.preco ?? "10200000",
    cambioBRLporUSD6: b.cambio ?? "5000000",
    motivo: versao === 1 ? null : b.motivo === undefined ? "preço digitado errado" : b.motivo,
  };
}
