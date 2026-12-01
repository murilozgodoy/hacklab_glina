// De reais para cotas (seção 4.5 do CLAUDE.md). Dono: B (Nader).
// O circuito trabalha só em cotas; a conversão acontece aqui, fora dele, com aritmética inteira.
// Todos os valores têm 6 casas decimais: valorBRL6, precoCotaUSD6, cambioBRLporUSD6 e a quantidade de cotas.
import type { ValorPublicado } from "./tipos";

export type CodigoErroConversao =
  | "PRECO_AUSENTE"
  | "PRECO_INVALIDO"
  | "CAMBIO_AUSENTE"
  | "CAMBIO_INVALIDO"
  | "VALOR_INVALIDO"
  | "QUANTIDADE_INVALIDA"
  | "FORA_DE_U64";

export class ErroConversao extends Error {
  readonly codigo: CodigoErroConversao;
  constructor(codigo: CodigoErroConversao, detalhe?: string) {
    super(detalhe ? `${codigo}: ${detalhe}` : codigo);
    this.name = "ErroConversao";
    this.codigo = codigo;
  }
}

/** Maior saldo que cabe no circuito (u64). */
export const MAX_U64 = 2n ** 64n - 1n;

// preço (6 casas) x câmbio (6 casas) dá o valor de 1 cota em reais com 12 casas.
const ESCALA = 10n ** 12n;

function positivo(
  v: bigint | null | undefined,
  ausente: CodigoErroConversao,
  invalido: CodigoErroConversao,
): bigint {
  if (v === null || v === undefined) throw new ErroConversao(ausente);
  if (typeof v !== "bigint" || v <= 0n) throw new ErroConversao(invalido, String(v));
  return v;
}

function precoVezesCambio(preco: bigint | null | undefined, cambio: bigint | null | undefined): bigint {
  return (
    positivo(preco, "PRECO_AUSENTE", "PRECO_INVALIDO") * positivo(cambio, "CAMBIO_AUSENTE", "CAMBIO_INVALIDO")
  );
}

export type EntradaConversao = {
  valorBRL6: bigint;
  precoCotaUSD6: bigint | null | undefined;
  cambioBRLporUSD6: bigint | null | undefined;
  /** true para "mais de" (investidor qualificado). O padrão é "pelo menos". */
  estrito?: boolean;
};

/**
 * Mínimo em unidades mínimas de cota (6 casas) para um valor em reais.
 *
 * Normal ("pelo menos"): teto(valorBRL6 x 10^12 / (preço x câmbio)). Arredondar para cima é o lado
 * seguro: nunca confirma quem ficou abaixo.
 *
 * Estrito ("mais de"): piso(...) + 1, o menor saldo cujo valor em reais é estritamente MAIOR que o
 * pedido. É a leitura exata de "superior a" (Resolução CVM 30, art. 12): quando a conta tem fração,
 * coincide com o teto; quando é exata, pede uma unidade a mais.
 */
export function converterBRLparaCotas(e: EntradaConversao): bigint {
  if (typeof e.valorBRL6 !== "bigint" || e.valorBRL6 <= 0n) {
    throw new ErroConversao("VALOR_INVALIDO", String(e.valorBRL6));
  }
  const porCota = precoVezesCambio(e.precoCotaUSD6, e.cambioBRLporUSD6);
  const alvo = e.valorBRL6 * ESCALA;
  const piso = alvo / porCota;
  const minimo = e.estrito ? piso + 1n : alvo % porCota === 0n ? piso : piso + 1n;
  if (minimo > MAX_U64) throw new ErroConversao("FORA_DE_U64", minimo.toString());
  return minimo;
}

/** Valor em reais (6 casas) de uma quantidade de cotas, arredondado para baixo. Para a tela mostrar "R$ X = N cotas". */
export function valorEmBRL6(
  quantidade: bigint,
  precoCotaUSD6: bigint | null | undefined,
  cambioBRLporUSD6: bigint | null | undefined,
): bigint {
  if (typeof quantidade !== "bigint" || quantidade < 0n) {
    throw new ErroConversao("QUANTIDADE_INVALIDA", String(quantidade));
  }
  return (quantidade * precoVezesCambio(precoCotaUSD6, cambioBRLporUSD6)) / ESCALA;
}

const DECIMAL = /^(0|[1-9][0-9]{0,77})$/;

function lerDecimal(texto: unknown, ausente: CodigoErroConversao, invalido: CodigoErroConversao): bigint {
  if (texto === null || texto === undefined || texto === "") throw new ErroConversao(ausente);
  if (typeof texto !== "string" || !DECIMAL.test(texto)) throw new ErroConversao(invalido, String(texto));
  return positivo(BigInt(texto), ausente, invalido);
}

/** Lê o preço e o câmbio de um valor publicado (texto, 6 casas). Ausente e inválido têm códigos diferentes. */
export function precoECambio(valor: Pick<ValorPublicado, "precoCotaUSD6" | "cambioBRLporUSD6"> | null | undefined): {
  precoCotaUSD6: bigint;
  cambioBRLporUSD6: bigint;
} {
  if (valor === null || valor === undefined || typeof valor !== "object") throw new ErroConversao("PRECO_AUSENTE");
  return {
    precoCotaUSD6: lerDecimal(valor.precoCotaUSD6, "PRECO_AUSENTE", "PRECO_INVALIDO"),
    cambioBRLporUSD6: lerDecimal(valor.cambioBRLporUSD6, "CAMBIO_AUSENTE", "CAMBIO_INVALIDO"),
  };
}
