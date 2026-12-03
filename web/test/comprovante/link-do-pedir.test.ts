// Link que abre a /pedir com o motivo e o valor já escolhidos: "…/pt/pedir#motivo=FINANCIAMENTO&valor=85000".
// O link só preenche o formulário. Quem cria o pedido continua sendo a pessoa, ao tocar no botão.
// Tudo o que foge do formato é recusado (null): melhor abrir a tela com o padrão do que adivinhar.
import { describe, expect, it } from "vitest";
import { valorDoPedido } from "../../app/[locale]/verificar/valor";
import { MOTIVOS_DO_PEDIR, lerPreenchimentoDoPedir, montarLinkDoPedir } from "../../lib/link-do-pedir";

const SITE = "https://site.exemplo";

describe("MOTIVOS_DO_PEDIR", () => {
  it("são os cinco motivos do pedido (com \"Outros\", 02/12)", () => {
    expect([...MOTIVOS_DO_PEDIR]).toEqual(["ALUGUEL", "FINANCIAMENTO", "EMPRESTIMO", "INVESTIDOR_QUALIFICADO", "OUTRO"]);
  });
});

describe("lerPreenchimentoDoPedir", () => {
  it("lê o motivo e o valor, com ou sem o # na frente", () => {
    const esperado = { motivo: "FINANCIAMENTO", valor: "85000" };
    expect(lerPreenchimentoDoPedir("#motivo=FINANCIAMENTO&valor=85000")).toEqual(esperado);
    expect(lerPreenchimentoDoPedir("motivo=FINANCIAMENTO&valor=85000")).toEqual(esperado);
  });

  it("a ordem dos dois não importa", () => {
    expect(lerPreenchimentoDoPedir("#valor=85000&motivo=FINANCIAMENTO")).toEqual({ motivo: "FINANCIAMENTO", valor: "85000" });
  });

  it("aceita cada um dos quatro motivos", () => {
    for (const motivo of MOTIVOS_DO_PEDIR) {
      expect(lerPreenchimentoDoPedir(`#motivo=${motivo}&valor=60000`), motivo).toEqual({ motivo, valor: "60000" });
    }
  });

  it("o motivo tem de ser exatamente um dos quatro, em maiúsculas", () => {
    for (const motivo of ["aluguel", "Aluguel", "ALUGUEL ", " ALUGUEL", "ALUGUEL%20", "ALUGUEIS", "RENDA", "", "1", "ALUGUEL,FINANCIAMENTO", "toString", "__proto__"]) {
      expect(lerPreenchimentoDoPedir(`#motivo=${motivo}&valor=60000`), `"${motivo}"`).toBeNull();
    }
  });

  it("o valor devolvido é o texto como veio, só com algarismos", () => {
    expect(lerPreenchimentoDoPedir("#motivo=ALUGUEL&valor=1")).toEqual({ motivo: "ALUGUEL", valor: "1" });
    expect(lerPreenchimentoDoPedir("#motivo=ALUGUEL&valor=1000000")).toEqual({ motivo: "ALUGUEL", valor: "1000000" });
    // 12 algarismos é o máximo que o campo de valor aceita.
    expect(lerPreenchimentoDoPedir("#motivo=ALUGUEL&valor=999999999999")).toEqual({ motivo: "ALUGUEL", valor: "999999999999" });
  });

  it("valor vazio, zero, zero à esquerda, com mais de 12 algarismos, espaço, sinal, ponto, vírgula ou letra: null", () => {
    const ruins = [
      "",
      "0",
      "060000",
      "00",
      "1000000000000", // 13 algarismos
      " 60000",
      "60000 ",
      "60 000",
      "60%20000",
      "60+000",
      "+60000",
      "-60000",
      "60.000",
      "60,000",
      "60000,00",
      "60000.00",
      "60k",
      "R$60000",
      "6e4",
      "0x10",
      "٦٠٠٠٠", // algarismos de outro alfabeto
      "%36%30%30%30%30", // "60000" codificado: não decodificamos
    ];
    for (const valor of ruins) {
      expect(lerPreenchimentoDoPedir(`#motivo=ALUGUEL&valor=${valor}`), `"${valor}"`).toBeNull();
    }
  });

  it("exige os dois: só o motivo ou só o valor é null", () => {
    expect(lerPreenchimentoDoPedir("#motivo=ALUGUEL")).toBeNull();
    expect(lerPreenchimentoDoPedir("#valor=60000")).toBeNull();
    expect(lerPreenchimentoDoPedir("#motivo=ALUGUEL&valor")).toBeNull();
    expect(lerPreenchimentoDoPedir("#motivo&valor=60000")).toBeNull();
  });

  it("# vazio, âncora da página ou texto qualquer: null", () => {
    for (const hash of ["", "#", "#conteudo", "#seguro", "#&", "#=", "#motivo=ALUGUEL&valor=60000#outro", "#%E0%A4%A"]) {
      expect(lerPreenchimentoDoPedir(hash), `"${hash}"`).toBeNull();
    }
  });

  it("parâmetro repetido é null, mesmo com o mesmo conteúdo", () => {
    expect(lerPreenchimentoDoPedir("#motivo=ALUGUEL&motivo=FINANCIAMENTO&valor=60000")).toBeNull();
    expect(lerPreenchimentoDoPedir("#motivo=ALUGUEL&motivo=ALUGUEL&valor=60000")).toBeNull();
    expect(lerPreenchimentoDoPedir("#motivo=ALUGUEL&valor=60000&valor=1")).toBeNull();
    expect(lerPreenchimentoDoPedir("#motivo=ALUGUEL&valor=60000&valor=60000")).toBeNull();
  });

  it("o nome do parâmetro é exato: maiúsculas ou nome codificado não valem", () => {
    expect(lerPreenchimentoDoPedir("#Motivo=ALUGUEL&valor=60000")).toBeNull();
    expect(lerPreenchimentoDoPedir("#motivo=ALUGUEL&VALOR=60000")).toBeNull();
    expect(lerPreenchimentoDoPedir("#%6Dotivo=ALUGUEL&valor=60000")).toBeNull();
    expect(lerPreenchimentoDoPedir("#motivo=ALUGUEL&valor=60000=1")).toBeNull();
  });

  it("ignora outros parâmetros e nunca devolve contato", () => {
    const lido = lerPreenchimentoDoPedir("#motivo=EMPRESTIMO&valor=120000&wa=5511987654321&email=alguem@exemplo.com&ate=1796222619&utm=x");
    expect(lido).toEqual({ motivo: "EMPRESTIMO", valor: "120000" });
    expect(Object.keys(lido!).sort()).toEqual(["motivo", "valor"]);
    expect(JSON.stringify(lido)).not.toContain("5511987654321");
    expect(JSON.stringify(lido)).not.toContain("alguem@exemplo.com");
  });

  it("código de pedido, de comprovante ou link de carteira não é preenchimento: null", () => {
    const deOutraTela = [
      "#p1.1.60000000000.1.1.abc.def.1176470589",
      "#p2.1.60000000000.1.1.1.2.3",
      "#p2.1.60000000000.1.1.1.2.3&ate=1796222619&wa=5511900000000",
      "#r1.1.0xabc.123",
      "#r2.1.1.2.3.4.ABCDEF234567.14656",
      "#carteira=0xb57008298531c3b24c2f747b43eac31e1d0eabcd",
      // Mesmo com motivo e valor grudados depois: o link é de outra tela.
      "#p2.1.60000000000.1.1.1.2.3&motivo=ALUGUEL&valor=60000",
      "#r2.1.1.2.3.4.ABCDEF234567.14656&motivo=ALUGUEL&valor=60000",
      "#motivo=ALUGUEL&valor=60000&p1.1.60000000000.1.1.abc.def.1176470589",
      "#carteira=0xb57008298531c3b24c2f747b43eac31e1d0eabcd&motivo=ALUGUEL&valor=60000",
      "#motivo=ALUGUEL&valor=60000&carteira=0xb57008298531c3b24c2f747b43eac31e1d0eabcd",
    ];
    for (const hash of deOutraTela) {
      expect(lerPreenchimentoDoPedir(hash), hash).toBeNull();
    }
  });
});

describe("montarLinkDoPedir", () => {
  it("monta o link com o motivo e o valor no #", () => {
    expect(montarLinkDoPedir(SITE, "pt", { motivo: "FINANCIAMENTO", reais: 85000n })).toBe(`${SITE}/pt/pedir#motivo=FINANCIAMENTO&valor=85000`);
    expect(montarLinkDoPedir(SITE, "en", { motivo: "ALUGUEL", reais: 1n })).toBe(`${SITE}/en/pedir#motivo=ALUGUEL&valor=1`);
    expect(montarLinkDoPedir(SITE, "es", { motivo: "INVESTIDOR_QUALIFICADO", reais: 1_000_000n })).toBe(`${SITE}/es/pedir#motivo=INVESTIDOR_QUALIFICADO&valor=1000000`);
  });

  it("tira a barra final da origem", () => {
    expect(montarLinkDoPedir(`${SITE}/`, "pt", { motivo: "ALUGUEL", reais: 60000n })).toBe(`${SITE}/pt/pedir#motivo=ALUGUEL&valor=60000`);
    expect(montarLinkDoPedir("http://localhost:3000/", "pt", { motivo: "ALUGUEL", reais: 60000n })).toBe("http://localhost:3000/pt/pedir#motivo=ALUGUEL&valor=60000");
  });

  it("o motivo e o valor ficam só no #, que o navegador não manda ao servidor", () => {
    const url = new URL(montarLinkDoPedir(SITE, "pt", { motivo: "EMPRESTIMO", reais: 120000n }));
    expect(url.pathname).toBe("/pt/pedir");
    expect(url.search).toBe("");
    expect(url.hash).toBe("#motivo=EMPRESTIMO&valor=120000");
  });

  it("recusa idioma fora de pt, en e es", () => {
    for (const idioma of ["fr", "PT", "", "pt-BR", "pt/../en", "en#x"]) {
      expect(() => montarLinkDoPedir(SITE, idioma, { motivo: "ALUGUEL", reais: 60000n }), `"${idioma}"`).toThrow();
    }
  });

  it("recusa valor menor que 1 ou com mais de 12 algarismos", () => {
    for (const reais of [0n, -1n, -60000n, 1_000_000_000_000n, 10n ** 20n]) {
      expect(() => montarLinkDoPedir(SITE, "pt", { motivo: "ALUGUEL", reais }), String(reais)).toThrow();
    }
    expect(montarLinkDoPedir(SITE, "pt", { motivo: "ALUGUEL", reais: 999_999_999_999n })).toBe(`${SITE}/pt/pedir#motivo=ALUGUEL&valor=999999999999`);
  });

  it("recusa motivo fora da lista (quem chama sem os tipos)", () => {
    expect(() => montarLinkDoPedir(SITE, "pt", { motivo: "RENDA" as never, reais: 60000n })).toThrow();
    expect(() => montarLinkDoPedir(SITE, "pt", { motivo: "ALUGUEL&wa=5511900000000" as never, reais: 60000n })).toThrow();
  });
});

describe("ida e volta", () => {
  it("o link montado é lido de volta com o mesmo motivo e o mesmo valor, nos quatro motivos e nos três idiomas", () => {
    for (const idioma of ["pt", "en", "es"]) {
      for (const motivo of MOTIVOS_DO_PEDIR) {
        for (const reais of [1n, 60000n, 85000n, 1_000_000n, 999_999_999_999n]) {
          const link = montarLinkDoPedir(SITE, idioma, { motivo, reais });
          expect(lerPreenchimentoDoPedir(new URL(link).hash), link).toEqual({ motivo, valor: String(reais) });
        }
      }
    }
  });
});

describe("o valor do link no campo de valor da tela", () => {
  // O campo lê o texto no formato do idioma ("60.000,00" em pt e es, "60,000.00" em en).
  // Algarismos puros não têm separador, então dão o mesmo número de reais nos três.
  it("dá o mesmo número de reais em pt, en e es", () => {
    for (const reais of [1n, 60000n, 85000n, 1_000_000n, 999_999_999_999n]) {
      const lido = lerPreenchimentoDoPedir(new URL(montarLinkDoPedir(SITE, "pt", { motivo: "FINANCIAMENTO", reais })).hash);
      expect(lido).not.toBeNull();
      for (const idioma of ["pt", "en", "es"]) {
        // valorDoPedido devolve reais com 6 casas (BRL6).
        expect(valorDoPedido(lido!.valor, idioma), `${reais} em ${idioma}`).toBe(reais * 1_000_000n);
      }
    }
  });

  it("R$ 85.000 do link é 85000000000 com 6 casas", () => {
    const lido = lerPreenchimentoDoPedir("#motivo=FINANCIAMENTO&valor=85000");
    for (const idioma of ["pt", "en", "es"]) {
      expect(valorDoPedido(lido!.valor, idioma), idioma).toBe(85_000_000_000n);
    }
  });
});
