// Câmbio de mercado, de fontes públicas de fora, para mostrar o valor da posição na moeda que a
// pessoa escolher (a /cota, "Em outra moeda").
//
// O preço da cota continua sendo o da gestora, em dólar, gravado no contrato ValorCota. Só a
// conversão do dólar para a moeda escolhida vem de fora. Esse câmbio NÃO é o da gestora (que
// fica no contrato e é o que o comprovante usa) e não é comprovado pela blockchain: a tela diz a
// fonte e a data.
//
// Fontes, nesta ordem, as duas sem chave e com CORS aberto (conferido em 02/12):
//   1. Frankfurter (api.frankfurter.dev): taxas de referência do Banco Central Europeu,
//      publicadas nos dias úteis por volta das 16h de Frankfurt. Código aberto (MIT).
//   2. ExchangeRate-API (open.er-api.com), plano aberto: uma atualização por dia. Os termos pedem
//      o crédito "Rates By Exchange Rate API" com link, que a tela mostra quando ela é usada.
// Falha nunca vira zero: sem resposta válida das duas, `buscarCambio` lança ErroDeCambio.
// Sem dependência nova: só `fetch`.

export const MOEDAS = ["BRL", "USD", "EUR", "GBP", "CHF", "JPY", "CAD", "MXN", "CNY"] as const;
export type Moeda = (typeof MOEDAS)[number];

export type CodigoDaFonte = "FRANKFURTER" | "EXCHANGERATE_API";

export type Cotacao = {
  moeda: Moeda;
  /** Quanto vale 1 dólar na moeda, com 6 casas decimais (5.592800 BRL = 5592800n). */
  taxa6: bigint;
  /** Dia da taxa (AAAA-MM-DD); null para o dólar, que não precisa de fonte. */
  dataISO: string | null;
  fonte: CodigoDaFonte | "IDENTIDADE";
};

export class ErroDeCambio extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ErroDeCambio";
  }
}

type Leitura = { taxa6: bigint; dataISO: string };

/** Número positivo e finito -> inteiro com 6 casas, arredondando a 7ª casa. */
export function decimalPara6(valor: unknown): bigint {
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor <= 0) {
    throw new ErroDeCambio(`taxa inválida: ${String(valor)}`);
  }
  const [inteiro, fracao = ""] = valor.toFixed(7).split(".");
  const seteCasas = BigInt(inteiro! + fracao.padEnd(7, "0"));
  const arredondado = (seteCasas + 5n) / 10n;
  if (arredondado <= 0n) throw new ErroDeCambio(`taxa pequena demais: ${valor}`);
  return arredondado;
}

function objeto(x: unknown): Record<string, unknown> {
  if (typeof x !== "object" || x === null || Array.isArray(x)) throw new ErroDeCambio("resposta não é um objeto");
  return x as Record<string, unknown>;
}

function dataValida(texto: unknown): string {
  if (typeof texto !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(texto) || Number.isNaN(Date.parse(`${texto}T00:00:00Z`))) {
    throw new ErroDeCambio(`data inválida: ${String(texto)}`);
  }
  return texto;
}

function taxaDe(taxas: unknown, moeda: Moeda): bigint {
  const t = objeto(taxas)[moeda];
  if (t === undefined) throw new ErroDeCambio(`a fonte não trouxe ${moeda}`);
  return decimalPara6(t);
}

/** Resposta de https://api.frankfurter.dev/v1/latest?base=USD&symbols=<MOEDA>. */
export function lerFrankfurter(json: unknown, moeda: Moeda): Leitura {
  const r = objeto(json);
  if (r["base"] !== "USD") throw new ErroDeCambio(`base inesperada: ${String(r["base"])}`);
  return { taxa6: taxaDe(r["rates"], moeda), dataISO: dataValida(r["date"]) };
}

/** Resposta de https://open.er-api.com/v6/latest/USD. */
export function lerExchangeRateApi(json: unknown, moeda: Moeda): Leitura {
  const r = objeto(json);
  if (r["result"] !== "success") throw new ErroDeCambio(`a fonte respondeu ${String(r["result"])}`);
  if (r["base_code"] !== "USD") throw new ErroDeCambio(`base inesperada: ${String(r["base_code"])}`);
  const unix = r["time_last_update_unix"];
  if (typeof unix !== "number" || !Number.isFinite(unix) || unix <= 0) throw new ErroDeCambio("horário inválido");
  return { taxa6: taxaDe(r["rates"], moeda), dataISO: new Date(unix * 1000).toISOString().slice(0, 10) };
}

export const FONTES_DE_CAMBIO: readonly {
  codigo: CodigoDaFonte;
  url: (moeda: Moeda) => string;
  ler: (json: unknown, moeda: Moeda) => Leitura;
}[] = [
  { codigo: "FRANKFURTER", url: (m) => `https://api.frankfurter.dev/v1/latest?base=USD&symbols=${m}`, ler: lerFrankfurter },
  { codigo: "EXCHANGERATE_API", url: () => "https://open.er-api.com/v6/latest/USD", ler: lerExchangeRateApi },
];

type Buscar = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * Quanto vale 1 dólar na moeda, pela primeira fonte que responder certo. `buscar` é o `fetch`
 * (por parâmetro, para testar sem rede). Nenhum dado da pessoa vai junto: sem cookie, sem a
 * página de origem (a /cota leva a carteira no endereço) e sem cache do navegador.
 */
export async function buscarCambio(moeda: Moeda, buscar: Buscar, tempoMaximoMs = 8_000): Promise<Cotacao> {
  if (!(MOEDAS as readonly string[]).includes(moeda)) throw new ErroDeCambio(`moeda fora da lista: ${String(moeda)}`);
  if (moeda === "USD") return { moeda, taxa6: 1_000_000n, dataISO: null, fonte: "IDENTIDADE" };
  const falhas: string[] = [];
  for (const fonte of FONTES_DE_CAMBIO) {
    try {
      const resposta = await buscar(fonte.url(moeda), {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
        signal: AbortSignal.timeout(tempoMaximoMs),
      });
      if (!resposta.ok) throw new ErroDeCambio(`HTTP ${resposta.status}`);
      const { taxa6, dataISO } = fonte.ler(await resposta.json(), moeda);
      return { moeda, taxa6, dataISO, fonte: fonte.codigo };
    } catch (e) {
      falhas.push(`${fonte.codigo}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  throw new ErroDeCambio(`nenhuma fonte de câmbio respondeu (${falhas.join("; ")})`);
}

/**
 * Valor da posição na moeda, com 6 casas, só com inteiros:
 * unidades (com `decimals` casas) × preço em dólar (6 casas) × taxa (6 casas), arredondando para baixo.
 */
export function valorNaMoeda6(unidades: bigint, decimals: number, precoUSD6: bigint, taxa6: bigint): bigint {
  return (unidades * precoUSD6 * taxa6) / (10n ** BigInt(decimals) * 1_000_000n);
}
