// Campo de valor em reais de /verificar. Dono: C (Murilo).
// O número que vai para o núcleo sai sempre de lerReais, nunca do texto mostrado: o eco com ponto
// de milhar embaixo do campo é só para a pessoa conferir, e diz exatamente o número do pedido.
import { formatarReais, lerReais } from "../../../lib/formatos";

/**
 * Reais com 6 casas que vão no pedido, ou null se o texto não for um valor. O texto é lido no
 * formato do idioma da tela (`lerReais`): em inglês, "60,000.00"; em português e espanhol, "60.000,00".
 */
export function valorDoPedido(texto: string, locale = "pt"): bigint | null {
  return lerReais(texto, locale);
}

export type EcoDoValor = { tipo: "vazio" } | { tipo: "ilegivel" } | { tipo: "ok"; texto: string; valorBRL6: bigint };

/** O valor digitado, como vai no pedido: "60.000,00" vira "R$ 60.000". */
export function ecoDoValor(texto: string, locale: string): EcoDoValor {
  if (texto.trim() === "") return { tipo: "vazio" };
  const valorBRL6 = valorDoPedido(texto, locale);
  if (valorBRL6 === null) return { tipo: "ilegivel" };
  return { tipo: "ok", texto: formatarReais(valorBRL6, locale), valorBRL6 };
}
