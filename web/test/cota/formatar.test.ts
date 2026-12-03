import { describe, expect, it } from "vitest";
import {
  dataCurta,
  dataHoraEmBrasilia,
  encurtarEndereco,
  hojeEmBrasilia,
  idiomaIntl,
  moeda6,
} from "../../app/[locale]/cota/formatar";

// O Intl separa "R$" do número com espaço que não quebra; nos testes, vira espaço comum.
const limpo = (s: string) => s.replace(/[  ]/g, " ");

describe("formatação da tela /cota", () => {
  it("idioma do Intl a partir da rota", () => {
    expect(idiomaIntl("pt")).toBe("pt-BR");
    expect(idiomaIntl("en")).toBe("en-US");
    expect(idiomaIntl("es")).toBe("es");
  });

  it("reais com 6 casas viram centavos exatos, arredondando para baixo, sem ponto flutuante", () => {
    expect(limpo(moeda6("76500000000", "BRL", "pt-BR"))).toBe("R$ 76.500,00");
    expect(limpo(moeda6("1999999", "BRL", "pt-BR"))).toBe("R$ 1,99");
    // 9.007.199.254.740.993,01 não cabe num número de ponto flutuante: continua exato
    expect(limpo(moeda6("9007199254740993010000", "BRL", "pt-BR"))).toBe("R$ 9.007.199.254.740.993,01");
    expect(limpo(moeda6("10200000", "USD", "pt-BR"))).toBe("US$ 10,20");
    expect(limpo(moeda6("76500000000", "BRL", "en-US"))).toBe("R$76,500.00");
    expect(limpo(moeda6("76500000000", "BRL", "es"))).toMatch(/R\$/);
    expect(limpo(moeda6("10200000", "USD", "es"))).toMatch(/US\$/);
  });

  it("data e hora no fuso de Brasília, não em UTC", () => {
    // 02:30 UTC de 01/12 ainda é 30/11 em Brasília (UTC-3)
    expect(limpo(dataHoraEmBrasilia("2026-12-01T02:30:00Z", "pt-BR"))).toBe("30/11/2026, 23:30");
    expect(hojeEmBrasilia(new Date("2026-12-01T02:30:00Z"))).toBe("2026-11-30");
    expect(hojeEmBrasilia(new Date("2026-12-01T03:30:00Z"))).toBe("2026-12-01");
  });

  it("data AAAA-MM-DD sem mudar de dia por causa do fuso", () => {
    expect(dataCurta("2026-11-30", "pt-BR")).toBe("30/11/2026");
    expect(dataCurta("2026-11-30", "en-US")).toBe("11/30/2026");
  });

  it("data vazia ou inválida não quebra a tela", () => {
    expect(dataHoraEmBrasilia("", "pt-BR")).toBe("");
    expect(dataCurta("ontem", "pt-BR")).toBe("ontem");
  });

  it("endereço curto mostra o começo e o fim", () => {
    expect(encurtarEndereco("0xe4973a901a68aa4b2332f4a66b9d16e043291743")).toBe("0xe497…1743");
  });
});

describe("data por extenso", () => {
  it("dia, mês por extenso e hora, em Brasília", async () => {
    const { dataHoraLonga } = await import("../../app/[locale]/cota/formatar");
    expect(dataHoraLonga("2026-12-01T02:30:00Z", "pt-BR")).toMatch(/^30 de novembro de 2026.*23:30$/);
    expect(dataHoraLonga("", "pt-BR")).toBe("");
  });
});

describe("idioma dos números", () => {
  it("com os textos da /cota em pt, en e es, números e datas seguem o idioma da tela; idioma sem textos cai no português", async () => {
    const { idiomaDosNumeros, moeda6 } = await import("../../app/[locale]/cota/formatar");
    expect(idiomaDosNumeros("pt")).toBe("pt-BR");
    expect(idiomaDosNumeros("en")).toBe("en-US");
    expect(idiomaDosNumeros("es")).toBe("es");
    expect(idiomaDosNumeros("fr")).toBe("pt-BR");
    // A revisão de 01/12 viu "R$ 75.150" e "1.500 shares" em inglês: o separador de milhar é o do idioma.
    expect(moeda6("75150000000", "BRL", idiomaDosNumeros("en"))).toContain("75,150.00");
    expect(moeda6("75150000000", "BRL", idiomaDosNumeros("pt"))).toContain("75.150,00");
  });
});

describe("textoDeBytes32: a referência de pagamento em letras", () => {
  it("lê o texto gravado em bytes32, sem os zeros do fim", async () => {
    const { textoDeBytes32 } = await import("../../app/[locale]/cota/formatar");
    expect(textoDeBytes32("0x504147414d454e544f2d464943544943494f2d30303139000000000000000000")).toBe("PAGAMENTO-FICTICIO-0019");
  });
  it("devolve null quando não é texto legível", async () => {
    const { textoDeBytes32 } = await import("../../app/[locale]/cota/formatar");
    expect(textoDeBytes32("0x" + "0".repeat(64))).toBeNull();
    expect(textoDeBytes32("0xff00000000000000000000000000000000000000000000000000000000000000")).toBeNull();
    expect(textoDeBytes32("0x410042" + "0".repeat(58))).toBeNull();
    expect(textoDeBytes32("PAGAMENTO")).toBeNull();
    expect(textoDeBytes32("0x4142")).toBeNull();
  });
});

describe("moeda6 em outras moedas (valor em outra moeda, 02/12)", () => {
  it("usa as casas decimais de cada moeda e arredonda para baixo", async () => {
    const { moeda6 } = await import("../../app/[locale]/cota/formatar");
    expect(limpo(moeda6("14135046750", "EUR", "pt-BR"))).toBe("€ 14.135,04");
    expect(limpo(moeda6("14135046750", "EUR", "en-US"))).toBe("€14,135.04");
    // o iene não tem centavos
    expect(limpo(moeda6("2383425999999", "JPY", "pt-BR"))).toBe("JP¥ 2.383.425");
    expect(limpo(moeda6("1999999", "GBP", "en-US"))).toBe("£1.99");
  });
});
