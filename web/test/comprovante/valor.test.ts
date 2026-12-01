// Campo de valor em reais de /verificar. A revisão de 01/12 (PR 19) achou "60.000,00" virando cem
// vezes mais. O que vai para o núcleo é sempre o mesmo número, escreva a pessoa como escrever, e o
// eco com ponto de milhar que aparece embaixo do campo diz exatamente esse número.
import { describe, expect, it } from "vitest";
import { ecoDoValor, valorDoPedido } from "../../app/[locale]/verificar/valor";

const SESSENTA_MIL = 60_000_000_000n;
const UM_MILHAO = 1_000_000_000_000n;

describe("valorDoPedido", () => {
  it("sessenta mil é o mesmo número, escrito de qualquer jeito", () => {
    for (const escrito of ["60000", "60.000", "60.000,00", "60000,00", "60.000,0", "R$ 60.000,00", "R$60000", " 60 000 "]) {
      expect(valorDoPedido(escrito), escrito).toBe(SESSENTA_MIL);
    }
  });

  it("um milhão também", () => {
    for (const escrito of ["1000000", "1.000.000", "1.000.000,00", "R$ 1.000.000"]) {
      expect(valorDoPedido(escrito), escrito).toBe(UM_MILHAO);
    }
  });

  it("centavos são centavos, nunca multiplicam o valor", () => {
    expect(valorDoPedido("60.000,50")).toBe(60_000_500_000n);
    expect(valorDoPedido("60000,5")).toBe(60_000_500_000n);
  });

  it("o que não dá para entender é recusado, não adivinhado", () => {
    for (const escrito of ["", "abc", "60,000", "60.00", "6.0000", "60.000,001", "0", "-60000"]) {
      expect(valorDoPedido(escrito), escrito).toBeNull();
    }
  });
});

describe("ecoDoValor", () => {
  it("mostra o valor que vai no pedido, com ponto de milhar", () => {
    for (const escrito of ["60000", "60.000", "60.000,00", "R$ 60.000,00"]) {
      expect(ecoDoValor(escrito, "pt"), escrito).toEqual({ tipo: "ok", texto: "R$ 60.000", valorBRL6: SESSENTA_MIL });
    }
    expect(ecoDoValor("1.000.000", "pt")).toEqual({ tipo: "ok", texto: "R$ 1.000.000", valorBRL6: UM_MILHAO });
    expect(ecoDoValor("85000", "pt")).toMatchObject({ texto: "R$ 85.000" });
    expect(ecoDoValor("60000,5", "pt")).toMatchObject({ texto: "R$ 60.000,50" });
  });

  it("o eco e o pedido nunca discordam", () => {
    for (const escrito of ["60000", "60.000,00", "1.000.000", "150000", "7.650", "60.000,50", "abc", ""]) {
      const eco = ecoDoValor(escrito, "pt");
      expect(eco.tipo === "ok" ? eco.valorBRL6 : null, escrito).toBe(valorDoPedido(escrito));
    }
  });

  it("vazio e ilegível são estados diferentes", () => {
    expect(ecoDoValor("", "pt")).toEqual({ tipo: "vazio" });
    expect(ecoDoValor("   ", "pt")).toEqual({ tipo: "vazio" });
    expect(ecoDoValor("60,000", "pt")).toEqual({ tipo: "ilegivel" });
  });
});

// Revisão de 01/12: em inglês a dica pedia "60.000,00". Cada idioma aceita o próprio formato
// (en: vírgula no milhar e ponto nos centavos; pt e es: o contrário) e recusa o do outro, em vez de
// adivinhar: em inglês, "60.000" pode ser sessenta ou sessenta mil.
describe("valorDoPedido no formato do idioma da tela", () => {
  it("inglês: vírgula separa o milhar e ponto separa os centavos", () => {
    for (const escrito of ["60000", "60,000", "60,000.00", "60000.00", "60,000.0", "R$ 60,000.00", "R$60000", " 60 000 "]) {
      expect(valorDoPedido(escrito, "en"), escrito).toBe(SESSENTA_MIL);
    }
    for (const escrito of ["1000000", "1,000,000", "1,000,000.00", "R$ 1,000,000"]) {
      expect(valorDoPedido(escrito, "en"), escrito).toBe(UM_MILHAO);
    }
    expect(valorDoPedido("60,000.50", "en")).toBe(60_000_500_000n);
    expect(valorDoPedido("60000.5", "en")).toBe(60_000_500_000n);
  });

  it("inglês: o formato brasileiro é recusado, nunca lido como outro número", () => {
    // "60.000" seria sessenta (ponto decimal) ou sessenta mil (milhar brasileiro): ambíguo, recusa.
    for (const escrito of ["60.000", "60.000,00", "1.000.000", "60000,5", "60,00", "6,0000", "60,000.001", "0", "-60000", "abc", ""]) {
      expect(valorDoPedido(escrito, "en"), escrito).toBeNull();
    }
  });

  it("espanhol segue o formato brasileiro, e recusa o inglês", () => {
    for (const escrito of ["60000", "60.000", "60.000,00", "R$ 60.000,00"]) {
      expect(valorDoPedido(escrito, "es"), escrito).toBe(SESSENTA_MIL);
    }
    expect(valorDoPedido("60.000,50", "es")).toBe(60_000_500_000n);
    for (const escrito of ["60,000", "60,000.00", "60.00"]) {
      expect(valorDoPedido(escrito, "es"), escrito).toBeNull();
    }
  });

  it("português, com o idioma explícito, é o mesmo de antes", () => {
    expect(valorDoPedido("60.000,00", "pt")).toBe(SESSENTA_MIL);
    expect(valorDoPedido("60,000", "pt")).toBeNull();
    expect(valorDoPedido("60,000.00", "pt")).toBeNull();
  });

  it("o eco em inglês mostra o número lido, e nunca discorda do pedido", () => {
    expect(ecoDoValor("60,000.00", "en")).toEqual({ tipo: "ok", texto: "R$60,000", valorBRL6: SESSENTA_MIL });
    expect(ecoDoValor("60000.5", "en")).toMatchObject({ texto: "R$60,000.50" });
    expect(ecoDoValor("60.000", "en")).toEqual({ tipo: "ilegivel" });
    for (const escrito of ["60000", "60,000", "60.000", "60.000,00", "1,000,000", "60,000.50", "abc", ""]) {
      for (const locale of ["pt", "en", "es"]) {
        const eco = ecoDoValor(escrito, locale);
        expect(eco.tipo === "ok" ? eco.valorBRL6 : null, `${locale}: ${escrito}`).toBe(valorDoPedido(escrito, locale));
      }
    }
  });
});

describe("dicas do campo de valor nos três idiomas", () => {
  it("cada dica mostra exemplos que o campo daquele idioma aceita", async () => {
    for (const locale of ["pt", "en", "es"] as const) {
      const catalogo = (await import(`../../messages/${locale}.json`)).default as {
        verificar: { valorIlegivel: string };
        comprovante: { falha: { VALOR_DO_PEDIDO_INVALIDO: string } };
      };
      for (const dica of [catalogo.verificar.valorIlegivel, catalogo.comprovante.falha.VALOR_DO_PEDIDO_INVALIDO]) {
        const exemplos = dica.match(/\d[\d.,]*\d/g) ?? [];
        expect(exemplos.length, `${locale}: ${dica}`).toBeGreaterThanOrEqual(2);
        for (const e of exemplos) expect(valorDoPedido(e, locale), `${locale}: ${e}`).not.toBeNull();
      }
    }
  });
});
