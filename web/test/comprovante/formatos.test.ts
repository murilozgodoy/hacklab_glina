// Formatação das telas do comprovante: sem ponto flutuante, a partir de BigInt com 6 casas.
import { describe, expect, it } from "vitest";
import { extrairCodigo, formatarData, formatarReais, formatarUnidades, idiomaIntl } from "../../lib/formatos";

describe("formatarReais", () => {
  it("sem centavos quando são zero, com dois quando existem", () => {
    expect(formatarReais(60_000_000_000n, "pt")).toBe("R$ 60.000");
    expect(formatarReais(1_000_000_000_000n, "pt")).toBe("R$ 1.000.000");
    expect(formatarReais(60_000_500_000n, "pt")).toBe("R$ 60.000,50");
    expect(formatarReais(7_650_000_000n, "pt")).toBe("R$ 7.650");
  });

  it("valor enorme continua exato", () => {
    expect(formatarReais(9_007_199_254_740_993_000_000n, "pt")).toBe("R$ 9.007.199.254.740.993");
  });

  it("segue o idioma", () => {
    expect(formatarReais(60_000_500_000n, "en")).toBe("R$ 60,000.50");
  });
});

describe("formatarUnidades", () => {
  it("cotas com até 6 casas, sem zeros sobrando", () => {
    expect(formatarUnidades(1_176_470_589n, "pt")).toBe("1.176,470589");
    expect(formatarUnidades(100_000_000n, "pt")).toBe("100");
    expect(formatarUnidades(1n, "pt")).toBe("0,000001");
    expect(formatarUnidades(-5_500_000n, "pt")).toBe("-5,5");
  });

  it("preço e câmbio com pelo menos duas casas", () => {
    expect(formatarUnidades(10_200_000n, "pt", 6, 2)).toBe("10,20");
    expect(formatarUnidades(5_000_000n, "pt", 6, 2)).toBe("5,00");
    expect(formatarUnidades(10_234_500n, "pt", 6, 2)).toBe("10,2345");
  });
});

describe("formatarData", () => {
  it("não muda de dia por causa do fuso", () => {
    expect(formatarData("2026-11-30", "pt")).toBe("30/11/2026");
    expect(formatarData("2026-12-01", "pt")).toBe("01/12/2026");
  });

  it("data malformada volta como veio", () => {
    expect(formatarData("ontem", "pt")).toBe("ontem");
  });
});

describe("extrairCodigo", () => {
  it("fica com o que vem depois do #, ou com o texto inteiro", () => {
    expect(extrairCodigo("https://site/pt/verificar#r1.abc")).toBe("r1.abc");
    expect(extrairCodigo("  r1.abc \n")).toBe("r1.abc");
    expect(extrairCodigo("#carteira=0xabc")).toBe("carteira=0xabc");
    expect(extrairCodigo("")).toBe("");
  });
});

describe("idiomaIntl", () => {
  it("português do site é o do Brasil", () => {
    expect(idiomaIntl("pt")).toBe("pt-BR");
    expect(idiomaIntl("en")).toBe("en");
  });
});
