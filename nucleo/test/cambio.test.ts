import { describe, expect, it, vi } from "vitest";
import {
  ErroDeCambio,
  FONTES_DE_CAMBIO,
  MOEDAS,
  buscarCambio,
  decimalPara6,
  lerExchangeRateApi,
  lerFrankfurter,
  valorNaMoeda6,
} from "../src/cambio";

const FRANKFURTER = { amount: 1.0, base: "USD", date: "2026-12-02", rates: { BRL: 5.5928, EUR: 0.92115, JPY: 155.37 } };
const ER_API = {
  result: "success",
  base_code: "USD",
  time_last_update_unix: 1796256151, // 2026-12-03 00:02:31 UTC
  rates: { USD: 1, BRL: 5.589458, EUR: 0.921906 },
};

function resposta(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
}

describe("decimalPara6", () => {
  it("converte para inteiro com 6 casas, arredondando a 7ª casa", () => {
    expect(decimalPara6(5.5928)).toBe(5_592_800n);
    expect(decimalPara6(0.92115)).toBe(921_150n);
    expect(decimalPara6(155.37)).toBe(155_370_000n);
    expect(decimalPara6(0.0000005)).toBe(1n);
    expect(decimalPara6(1)).toBe(1_000_000n);
  });
  it("recusa zero, negativo, infinito e texto", () => {
    for (const v of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, "5,59", null, undefined, {}]) {
      expect(() => decimalPara6(v)).toThrow(ErroDeCambio);
    }
  });
});

describe("leitura das fontes", () => {
  it("Frankfurter (dados do Banco Central Europeu)", () => {
    expect(lerFrankfurter(FRANKFURTER, "EUR")).toEqual({ taxa6: 921_150n, dataISO: "2026-12-02" });
  });
  it("ExchangeRate-API: a data vem do horário da atualização, em UTC", () => {
    expect(lerExchangeRateApi(ER_API, "BRL")).toEqual({ taxa6: 5_589_458n, dataISO: "2026-12-03" });
  });
  it("recusa base que não é o dólar, moeda faltando, data inválida e resposta de erro", () => {
    expect(() => lerFrankfurter({ ...FRANKFURTER, base: "EUR" }, "BRL")).toThrow(ErroDeCambio);
    expect(() => lerFrankfurter(FRANKFURTER, "GBP")).toThrow(ErroDeCambio);
    expect(() => lerFrankfurter({ ...FRANKFURTER, date: "02/12/2026" }, "BRL")).toThrow(ErroDeCambio);
    expect(() => lerExchangeRateApi({ ...ER_API, result: "error" }, "BRL")).toThrow(ErroDeCambio);
    expect(() => lerExchangeRateApi({ ...ER_API, base_code: "BRL" }, "EUR")).toThrow(ErroDeCambio);
    expect(() => lerExchangeRateApi(null, "BRL")).toThrow(ErroDeCambio);
  });
});

describe("buscarCambio", () => {
  it("dólar não precisa de fonte de fora: 1 para 1, sem nenhuma chamada", async () => {
    const f = vi.fn();
    await expect(buscarCambio("USD", f)).resolves.toEqual({ moeda: "USD", taxa6: 1_000_000n, dataISO: null, fonte: "IDENTIDADE" });
    expect(f).not.toHaveBeenCalled();
  });

  it("usa o Frankfurter primeiro, sem mandar cookie nem a página de origem", async () => {
    const f = vi.fn(async (_url: string, _init?: RequestInit) => resposta(FRANKFURTER));
    const c = await buscarCambio("EUR", f);
    expect(c).toEqual({ moeda: "EUR", taxa6: 921_150n, dataISO: "2026-12-02", fonte: "FRANKFURTER" });
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe("https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR");
    expect(init).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
  });

  it("se o Frankfurter falha ou responde errado, usa a ExchangeRate-API", async () => {
    for (const primeira of [() => Promise.reject(new TypeError("rede")), async () => resposta({}, 500), async () => resposta({ oi: 1 })]) {
      const f = vi.fn(async (url: string) => (url.includes("frankfurter") ? primeira() : resposta(ER_API)));
      await expect(buscarCambio("BRL", f)).resolves.toEqual({
        moeda: "BRL",
        taxa6: 5_589_458n,
        dataISO: "2026-12-03",
        fonte: "EXCHANGERATE_API",
      });
    }
  });

  it("as duas fontes falham: erro, nunca zero", async () => {
    const f = vi.fn(async () => resposta({}, 503));
    await expect(buscarCambio("BRL", f)).rejects.toBeInstanceOf(ErroDeCambio);
  });

  it("moeda fora da lista é recusada antes de chamar qualquer fonte", async () => {
    const f = vi.fn();
    await expect(buscarCambio("XYZ" as never, f)).rejects.toBeInstanceOf(ErroDeCambio);
    expect(f).not.toHaveBeenCalled();
  });

  it("a lista de moedas e as duas fontes são as esperadas", () => {
    expect(MOEDAS).toEqual(["BRL", "USD", "EUR", "GBP", "CHF", "JPY", "CAD", "MXN", "CNY"]);
    expect(FONTES_DE_CAMBIO.map((f) => f.codigo)).toEqual(["FRANKFURTER", "EXCHANGERATE_API"]);
  });
});

describe("valorNaMoeda6", () => {
  it("cotas × preço em dólar × câmbio, em inteiros, com 6 casas e arredondando para baixo", () => {
    // 1.500 cotas (decimals 6) × US$ 10,23 × 0,92115 EUR/USD = 14.135,04675 EUR
    expect(valorNaMoeda6(1_500_000_000n, 6, 10_230_000n, 921_150n)).toBe(14_135_046_750n);
    // em dólar, câmbio 1
    expect(valorNaMoeda6(1_500_000_000n, 6, 10_230_000n, 1_000_000n)).toBe(15_345_000_000n);
    // fração que não fecha: arredonda para baixo
    expect(valorNaMoeda6(1n, 6, 1n, 1n)).toBe(0n);
  });
});
