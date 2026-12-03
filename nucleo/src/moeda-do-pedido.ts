// Pedido de comprovante em outra moeda (02/12, pedido do Nader).
//
// O que o comprovante confere NÃO muda: o pedido continua amarrado a um valor em reais (valorBRL6,
// no código do pedido) e o mínimo em cotas sai do preço e do câmbio da gestora, como sempre.
// Quem pede em euro (ou outra moeda) tem o valor convertido para reais NA HORA DO PEDIDO:
//   valor na moeda ÷ câmbio de mercado (moeda por dólar) = dólares, arredondando para cima;
//   dólares × câmbio da gestora (reais por dólar) = reais, arredondando para cima.
// Arredondar para cima nas duas contas é o lado seguro: nunca confirma quem ficou abaixo.
// Em dólar a taxa é 1, e só entra o câmbio da gestora, que está no contrato.
//
// A moeda, o valor original e o câmbio de mercado usado servem só para mostrar ("pelo menos
// € 10.000"). Viajam no link do pedido (parâmetros depois do código) e ficam guardados no navegador
// de quem pediu, que mostra o resultado com o que ELE guardou, e não com o que voltou no link.
import { ErroDeCambio, MOEDAS, type CodigoDaFonte, type Moeda } from "./cambio";
import type { Armazenamento } from "./registro-local"; // só o tipo: este arquivo continua leve para o navegador

export type MoedaDoPedido = {
  /** Nunca BRL: pedido em reais não leva nada disto. */
  moeda: Exclude<Moeda, "BRL">;
  /** Valor pedido, na moeda, com 6 casas. */
  valor6: bigint;
  /** Quanto valia 1 dólar na moeda, com 6 casas, na hora do pedido. */
  taxa6: bigint;
  /** Dia da taxa (AAAA-MM-DD); null no dólar. */
  dataISO: string | null;
  fonte: CodigoDaFonte | "IDENTIDADE";
};

/** Valor na moeda -> reais (6 casas), pelo dólar, arredondando para cima nas duas contas. */
export function valorBRL6DaMoeda(valor6: bigint, taxa6: bigint, cambioBRLporUSD6: bigint): bigint {
  if (valor6 <= 0n || taxa6 <= 0n || cambioBRLporUSD6 <= 0n) throw new ErroDeCambio("valor, taxa e câmbio precisam ser positivos");
  const teto = (a: bigint, b: bigint) => (a + b - 1n) / b;
  const usd6 = teto(valor6 * 1_000_000n, taxa6);
  return teto(usd6 * cambioBRLporUSD6, 1_000_000n);
}

const LETRA_DA_FONTE: Record<MoedaDoPedido["fonte"], string> = { FRANKFURTER: "F", EXCHANGERATE_API: "E", IDENTIDADE: "I" };
const FONTE_DA_LETRA = Object.fromEntries(Object.entries(LETRA_DA_FONTE).map(([f, l]) => [l, f])) as Record<string, MoedaDoPedido["fonte"]>;
const INTEIRO = /^[1-9][0-9]{0,30}$/;

function dataValida(texto: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === texto;
}

/**
 * Parâmetros para o fragmento do link do pedido. Só letras maiúsculas e algarismos: o WhatsApp
 * transforma "_", "-", "*" e "~" em formatação e quebra o link.
 */
export function moedaParaParametros(m: MoedaDoPedido): [string, string][] {
  const p: [string, string][] = [
    ["moeda", m.moeda],
    ["mv", m.valor6.toString()],
    ["mt", m.taxa6.toString()],
    ["mf", LETRA_DA_FONTE[m.fonte]],
  ];
  if (m.dataISO) p.push(["md", m.dataISO.replaceAll("-", "")]);
  return p;
}

/** O inverso de moedaParaParametros. Qualquer coisa estranha devolve null: o pedido continua valendo, em reais. */
export function moedaDosParametros(p: URLSearchParams): MoedaDoPedido | null {
  const moeda = p.get("moeda");
  const mv = p.get("mv");
  const mt = p.get("mt");
  const mf = p.get("mf");
  const md = p.get("md");
  if (moeda === null || !(MOEDAS as readonly string[]).includes(moeda) || moeda === "BRL") return null;
  if (mv === null || !INTEIRO.test(mv) || mt === null || !INTEIRO.test(mt)) return null;
  const fonte = mf === null ? undefined : FONTE_DA_LETRA[mf];
  if (fonte === undefined) return null;
  let dataISO: string | null = null;
  if (md !== null) {
    if (!/^\d{8}$/.test(md)) return null;
    dataISO = `${md.slice(0, 4)}-${md.slice(4, 6)}-${md.slice(6, 8)}`;
    if (!dataValida(dataISO)) return null;
  }
  return { moeda: moeda as MoedaDoPedido["moeda"], valor6: BigInt(mv), taxa6: BigInt(mt), dataISO, fonte };
}

// ---------- guardado no navegador de quem pediu ----------

export const CHAVE_MOEDAS_DOS_PEDIDOS = "glina-d5.pedidos-moeda.v1";
const MAX_GUARDADOS = 30;

function lerTudo(a: Armazenamento | null | undefined): Record<string, Record<string, string>> {
  try {
    const lido = JSON.parse(a?.getItem(CHAVE_MOEDAS_DOS_PEDIDOS) ?? "{}") as unknown;
    return typeof lido === "object" && lido !== null && !Array.isArray(lido) ? (lido as Record<string, Record<string, string>>) : {};
  } catch {
    return {};
  }
}

/** Guarda a moeda do pedido pelo código (desafio). Sem armazenamento, não faz nada e não lança. */
export function guardarMoedaDoPedido(a: Armazenamento | null | undefined, desafio: string, m: MoedaDoPedido): void {
  if (!a) return;
  try {
    const tudo = lerTudo(a);
    delete tudo[desafio.toLowerCase()];
    const entradas = [[desafio.toLowerCase(), Object.fromEntries(moedaParaParametros(m))], ...Object.entries(tudo)].slice(0, MAX_GUARDADOS);
    a.setItem(CHAVE_MOEDAS_DOS_PEDIDOS, JSON.stringify(Object.fromEntries(entradas)));
  } catch {
    // sem armazenamento: o resultado aparece em reais
  }
}

/** A moeda guardada para o pedido, ou null (pedido em reais, de outro navegador, ou guardado estragado). */
export function moedaDoPedidoGuardada(a: Armazenamento | null | undefined, desafio: string): MoedaDoPedido | null {
  const item = lerTudo(a)[desafio.toLowerCase()];
  if (typeof item !== "object" || item === null) return null;
  try {
    return moedaDosParametros(new URLSearchParams(item));
  } catch {
    return null;
  }
}
