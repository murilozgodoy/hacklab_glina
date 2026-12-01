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
  it("enquanto en e es não têm os textos da /cota, números e datas seguem o português da tela", async () => {
    const { idiomaDosNumeros } = await import("../../app/[locale]/cota/formatar");
    expect(idiomaDosNumeros("pt")).toBe("pt-BR");
    expect(idiomaDosNumeros("en")).toBe("pt-BR");
    expect(idiomaDosNumeros("es")).toBe("pt-BR");
  });
});
