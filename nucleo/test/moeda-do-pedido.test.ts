import { describe, expect, it } from "vitest";
import { montarFragmentoDoPedido, lerFragmentoDoPedido } from "../src/envio";
import {
  CHAVE_MOEDAS_DOS_PEDIDOS,
  guardarMoedaDoPedido,
  moedaDoPedidoGuardada,
  moedaDosParametros,
  moedaParaParametros,
  valorBRL6DaMoeda,
  type MoedaDoPedido,
} from "../src/moeda-do-pedido";

const EURO: MoedaDoPedido = { moeda: "EUR", valor6: 10_000_000_000n, taxa6: 921_150n, dataISO: "2026-12-02", fonte: "FRANKFURTER" };
const DESAFIO = "0x" + "1".repeat(64);
const CODIGO = "p2.1.60000000000.2.1.1.2.3";

function memoria() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe("valorBRL6DaMoeda", () => {
  it("passa pelo dólar e arredonda para cima nas duas contas (o lado seguro)", () => {
    // € 10.000 ÷ 0,92115 = US$ 10.855,995223... → 10.855,995224; × R$ 5,02 = R$ 54.497,096024... → 54.497,096025
    expect(valorBRL6DaMoeda(10_000_000_000n, 921_150n, 5_020_000n)).toBe(54_497_096_025n);
  });
  it("em dólar, a taxa é 1 e só entra o câmbio da gestora", () => {
    expect(valorBRL6DaMoeda(1_000_000_000n, 1_000_000n, 5_020_000n)).toBe(5_020_000_000n);
  });
  it("valor ou taxa não positivos são recusados", () => {
    expect(() => valorBRL6DaMoeda(0n, 1_000_000n, 5_000_000n)).toThrow();
    expect(() => valorBRL6DaMoeda(1n, 0n, 5_000_000n)).toThrow();
    expect(() => valorBRL6DaMoeda(1n, 1n, 0n)).toThrow();
  });
});

describe("parâmetros do link", () => {
  it("vão e voltam iguais, só com letras e algarismos", () => {
    const p = moedaParaParametros(EURO);
    for (const [, v] of p) expect(v).toMatch(/^[A-Z0-9]+$/);
    expect(moedaDosParametros(new URLSearchParams(p))).toEqual(EURO);
  });
  it("estragados ou incompletos somem (o pedido continua em reais)", () => {
    const certo = Object.fromEntries(moedaParaParametros(EURO));
    const estragos: Record<string, string>[] = [{ moeda: "XYZ" }, { moeda: "BRL" }, { mv: "0" }, { mv: "abc" }, { mt: "" }, { md: "20261340" }, { mf: "Q" }];
    for (const estrago of estragos) {
      expect(moedaDosParametros(new URLSearchParams({ ...certo, ...estrago }))).toBeNull();
    }
    expect(moedaDosParametros(new URLSearchParams({ mv: "1" }))).toBeNull();
    expect(moedaDosParametros(new URLSearchParams())).toBeNull();
  });
  it("o dólar vai sem data e sem fonte", () => {
    const dolar: MoedaDoPedido = { moeda: "USD", valor6: 5_000_000_000n, taxa6: 1_000_000n, dataISO: null, fonte: "IDENTIDADE" };
    expect(moedaDosParametros(new URLSearchParams(moedaParaParametros(dolar)))).toEqual(dolar);
  });
  it("no fragmento do pedido, junto com validade e contato, e o link antigo continua valendo", () => {
    const f = montarFragmentoDoPedido({ codigo: CODIGO, validoAte: 1796256151, contato: { tipo: "WHATSAPP", numero: "5511999998888" }, moeda: EURO });
    expect(lerFragmentoDoPedido(f)).toEqual({
      codigo: CODIGO,
      validoAte: 1796256151,
      contato: { tipo: "WHATSAPP", numero: "5511999998888" },
      moeda: EURO,
    });
    expect(lerFragmentoDoPedido(CODIGO)).toMatchObject({ codigo: CODIGO, moeda: null });
  });
});

describe("guardado no navegador de quem pediu", () => {
  it("guarda e lê pelo código do pedido; sem armazenamento, não quebra", () => {
    const a = memoria();
    guardarMoedaDoPedido(a, DESAFIO, EURO);
    expect(moedaDoPedidoGuardada(a, DESAFIO)).toEqual(EURO);
    expect(moedaDoPedidoGuardada(a, "0x" + "2".repeat(64))).toBeNull();
    expect(a.m.has(CHAVE_MOEDAS_DOS_PEDIDOS)).toBe(true);
    expect(() => guardarMoedaDoPedido(null, DESAFIO, EURO)).not.toThrow();
    expect(moedaDoPedidoGuardada(null, DESAFIO)).toBeNull();
  });
  it("guardado estragado vira null", () => {
    const a = memoria();
    a.setItem(CHAVE_MOEDAS_DOS_PEDIDOS, "{não é json");
    expect(moedaDoPedidoGuardada(a, DESAFIO)).toBeNull();
    a.setItem(CHAVE_MOEDAS_DOS_PEDIDOS, JSON.stringify({ [DESAFIO]: { moeda: "EUR" } }));
    expect(moedaDoPedidoGuardada(a, DESAFIO)).toBeNull();
  });
});
