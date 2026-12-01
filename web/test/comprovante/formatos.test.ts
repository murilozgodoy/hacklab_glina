// Formatação das telas do comprovante: sem ponto flutuante, a partir de BigInt com 6 casas.
import { describe, expect, it } from "vitest";
import { extrairCodigo, formatarCotasInteiras, formatarData, formatarSegundos, formatarReais, formatarUnidades, idiomaIntl, lerReais } from "../../lib/formatos";

describe("formatarReais", () => {
  it("sem centavos quando são zero, com dois quando existem", () => {
    expect(formatarReais(60_000_000_000n, "pt")).toBe("R$ 60.000");
    expect(formatarReais(1_000_000_000_000n, "pt")).toBe("R$ 1.000.000");
    expect(formatarReais(60_000_500_000n, "pt")).toBe("R$ 60.000,50");
    // Em espanhol, o padrão do Intl escreve "60.000 BRL"; a tela usa o símbolo, como na /cota e no câmbio "R$ 5,00".
    expect(formatarReais(60_000_000_000n, "es")).toContain("R$");
    expect(formatarReais(60_000_000_000n, "es")).not.toContain("BRL");
    expect(formatarReais(7_650_000_000n, "pt")).toBe("R$ 7.650");
  });

  it("valor enorme continua exato", () => {
    expect(formatarReais(9_007_199_254_740_993_000_000n, "pt")).toBe("R$ 9.007.199.254.740.993");
  });

  it("segue o idioma: o símbolo e a posição vêm do Intl", () => {
    expect(formatarReais(60_000_500_000n, "en")).toBe("R$60,000.50");
    expect(formatarReais(60_000_000_000n, "es")).toMatch(/60\.?000/);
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
    expect(formatarData("2026-11-30", "pt")).toBe("30 de novembro de 2026");
    expect(formatarData("2026-12-01", "pt")).toBe("1 de dezembro de 2026");
  });

  it("mês por extenso em todos os idiomas, sem confundir dia e mês", () => {
    expect(formatarData("2026-12-01", "en")).toBe("December 1, 2026");
    expect(formatarData("2026-11-30", "es")).toBe("30 de noviembre de 2026");
  });

  it("segundos com uma casa, com a palavra do idioma", () => {
    expect(formatarSegundos(1293, "pt")).toBe("1,3 segundo");
    expect(formatarSegundos(2049, "pt")).toBe("2,0 segundos");
    expect(formatarSegundos(1293, "en")).toBe("1.3 seconds");
    expect(formatarSegundos(1293, "es")).toBe("1,3 segundos");
  });

  it("cotas inteiras arredondam para baixo, porque a frase é um piso", () => {
    expect(formatarCotasInteiras(1_176_470_589n, "pt")).toBe("1.176");
    expect(formatarCotasInteiras(19_607_843_138n, "en")).toBe("19,607");
  });

  it("data malformada volta como veio", () => {
    expect(formatarData("ontem", "pt")).toBe("ontem");
  });
});

describe("extrairCodigo", () => {
  const R = "r1.1.1.AAbb-_cc.DDee.FFgg.AAAA.1176470589";
  const P = "p1.1.60000000000.1.1.AAbb.CCdd.1176470589";

  it("acha o código num link, sozinho ou no meio de uma mensagem", () => {
    expect(extrairCodigo(`https://site/pt/verificar#${R}`)).toEqual({ tipo: "RESPOSTA", codigo: R });
    expect(extrairCodigo(`  ${R} \n`)).toEqual({ tipo: "RESPOSTA", codigo: R });
    expect(extrairCodigo(`Segue meu comprovante: https://site/pt/verificar#${R}\nAbraço`)).toEqual({ tipo: "RESPOSTA", codigo: R });
    expect(extrairCodigo(`${R} obrigado`)).toEqual({ tipo: "RESPOSTA", codigo: R });
    expect(extrairCodigo(`https://site/pt/provar#${P}\nobrigada`)).toEqual({ tipo: "PEDIDO", codigo: P });
  });

  it("junta o código que o aplicativo de mensagens quebrou em linhas ou espaços", () => {
    const quebrado = `${R.slice(0, 12)}\n${R.slice(12, 20)} ${R.slice(20)}`;
    expect(extrairCodigo(quebrado)).toEqual({ tipo: "RESPOSTA", codigo: R });
  });

  it("o que não é pedido nem comprovante não vira código", () => {
    expect(extrairCodigo("#conteudo")).toBeNull();
    expect(extrairCodigo("#carteira=0xabc")).toBeNull();
    expect(extrairCodigo("isto não é um comprovante")).toBeNull();
    expect(extrairCodigo("")).toBeNull();
  });
});

describe("lerReais", () => {
  it("aceita o valor como as pessoas escrevem, sem multiplicar por causa dos centavos", () => {
    expect(lerReais("60000")).toBe(60_000_000_000n);
    expect(lerReais("60.000")).toBe(60_000_000_000n);
    expect(lerReais("60.000,00")).toBe(60_000_000_000n);
    expect(lerReais("R$ 60.000,00")).toBe(60_000_000_000n);
    expect(lerReais("60000,00")).toBe(60_000_000_000n);
    expect(lerReais(" 1.000.000 ")).toBe(1_000_000_000_000n);
    expect(lerReais("060000")).toBe(60_000_000_000n);
    expect(lerReais("60.000,50")).toBe(60_000_500_000n);
    expect(lerReais("60000,5")).toBe(60_000_500_000n);
  });

  it("recusa o que não dá para entender, em vez de adivinhar", () => {
    for (const ruim of ["", "0", "0,00", "abc", "60,000.00", "60.00", "1.2.3", "60000,123", "-5", "1e6", "9999999999999"]) {
      expect(lerReais(ruim), ruim).toBeNull();
    }
  });
});

describe("idiomaIntl", () => {
  it("português do site é o do Brasil", () => {
    expect(idiomaIntl("pt")).toBe("pt-BR");
    expect(idiomaIntl("en")).toBe("en");
  });
});

describe("extrairCodigo: pedido p2 (link de WhatsApp e e-mail)", () => {
  const p2 = "p2.1.60000000000.1.1.123456789.98765432109876543210.1176470589";
  it("acha o p2 no link, com validade e contato depois", () => {
    expect(extrairCodigo(`#${p2}&ate=1796222619&wa=5511900000000`)).toEqual({ tipo: "PEDIDO", codigo: p2 });
  });
  it("acha o p2 numa mensagem colada, mesmo quebrado em linhas", () => {
    expect(extrairCodigo(`Abra o link: https://x.test/pt/provar#${p2.slice(0, 30)}\n${p2.slice(30)} obrigado`)).toEqual({ tipo: "PEDIDO", codigo: p2 });
  });
});

describe("extrairCodigo: comprovante r2 (link de volta)", () => {
  const r2 = `r2.1.1.123.456.789.${"ABCDEFGH234567".repeat(3)}.1176470589`;
  it("acha o r2 no link e numa mensagem", () => {
    expect(extrairCodigo(`#${r2}`)).toEqual({ tipo: "RESPOSTA", codigo: r2 });
    expect(extrairCodigo(`Pronto. Abra o link para conferir: https://x.test/pt/verificar#${r2} obrigado`)).toEqual({ tipo: "RESPOSTA", codigo: r2 });
  });
});

