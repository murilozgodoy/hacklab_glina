// Pedido de comprovante em outra moeda, do lado das telas (/provar "Gerar um comprovante" e /pedir).
// A conta e o formato ficam no núcleo (nucleo/src/moeda-do-pedido.ts); aqui só se lê o campo,
// se busca o câmbio de mercado e se escreve o valor na moeda certa.
// Subcaminhos leves: o caminho principal do núcleo traria o motor do comprovante junto.
import { buscarCambio, type Moeda } from "@hacklab/nucleo/cambio";
import { valorBRL6DaMoeda, type MoedaDoPedido } from "@hacklab/nucleo/moeda-do-pedido";
import { moeda6 } from "@/app/[locale]/cota/formatar";
import { formatarReais, idiomaIntl, lerReais } from "./formatos";

export type ValorPreparado =
  | { ok: true; valorBRL6: bigint; moedaDoPedido: MoedaDoPedido | null }
  | { ok: false; falha: "VALOR_DO_PEDIDO_INVALIDO" | "SEM_CAMBIO" };

/**
 * O valor digitado (no formato do idioma da tela) na moeda escolhida -> o valor em reais que vai no
 * pedido. Em reais, nada muda. Em outra moeda, o câmbio de mercado de agora entra na conta e vai
 * junto, para a tela mostrar. `buscar` é o `fetch` (por parâmetro, para testar sem rede).
 */
export async function prepararValorDoPedido(e: {
  texto: string;
  moeda: Moeda;
  locale: string;
  cambioBRLporUSD6: bigint;
  buscar?: (url: string, init?: RequestInit) => Promise<Response>;
}): Promise<ValorPreparado> {
  const valor6 = lerReais(e.texto, e.locale);
  if (valor6 === null) return { ok: false, falha: "VALOR_DO_PEDIDO_INVALIDO" };
  if (e.moeda === "BRL") return { ok: true, valorBRL6: valor6, moedaDoPedido: null };
  let cotacao;
  try {
    cotacao = await buscarCambio(e.moeda, e.buscar ?? fetch);
  } catch {
    return { ok: false, falha: "SEM_CAMBIO" };
  }
  return {
    ok: true,
    valorBRL6: valorBRL6DaMoeda(valor6, cotacao.taxa6, e.cambioBRLporUSD6),
    moedaDoPedido: { moeda: e.moeda, valor6, taxa6: cotacao.taxa6, dataISO: cotacao.dataISO, fonte: cotacao.fonte },
  };
}

/** O valor do pedido como a pessoa pediu: "€ 10.000,00" se foi em euro; senão, em reais. */
export function textoDoValorDoPedido(valorBRL6: bigint, moeda: MoedaDoPedido | null | undefined, locale: string): string {
  return moeda ? moeda6(moeda.valor6.toString(), moeda.moeda, idiomaIntl(locale)) : formatarReais(valorBRL6, locale);
}

/** Símbolo da moeda para o prefixo do campo ("R$", "€", "US$"). */
export function simboloDaMoeda(moeda: Moeda, locale: string): string {
  const partes = new Intl.NumberFormat(idiomaIntl(locale), {
    style: "currency",
    currency: moeda,
    currencyDisplay: moeda === "BRL" ? "narrowSymbol" : "symbol",
  }).formatToParts(0);
  return partes.find((p) => p.type === "currency")?.value ?? moeda;
}

/** Um valor com 6 casas na moeda: "€ 10.000,00". */
export function textoNaMoeda(valor6: bigint, moeda: Moeda, locale: string): string {
  return moeda === "BRL" ? formatarReais(valor6, locale) : moeda6(valor6.toString(), moeda, idiomaIntl(locale));
}
