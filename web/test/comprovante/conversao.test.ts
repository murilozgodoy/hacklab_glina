// Bloco do pedido em /verificar e /provar (revisão de 01/12, itens 2 e 3).
// - O pedido dizia "cerca de 1.177 cotas" e o resultado, "pelo menos 1.176": a mesma demo com dois
//   números. Agora os dois usam a mesma conta, cotas inteiras arredondadas para baixo.
// - O atalho do preço aparecia duas vezes (na conversão e nos atalhos do pedido). Fica só nos atalhos.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import pt from "../../messages/pt.json";
import { AtalhosDoPedido, ConversaoDoPedido } from "../../components/Comprovante";
import { cotasInteirasDoPedido } from "../../lib/formatos";

// R$ 60 mil com a cota a US$ 10,20 e o dólar a R$ 5,00 (seção 6.3): 1.176,470589 cotas.
const MINIMO_ALUGUEL = 1_176_470_589n;
// Mais de R$ 1 milhão: o piso é 19.607,843137 cotas e o mínimo, uma unidade acima (ADR 0025).
const MINIMO_QUALIFICADO = 19_607_843_138n;
const PRECO = "https://sepolia.etherscan.io/tx/0x" + "ab".repeat(32);
const FOTO = "https://sepolia.etherscan.io/tx/0x" + "cd".repeat(32);

function html(elemento: ReturnType<typeof createElement>): string {
  const provedor = createElement(NextIntlClientProvider, { locale: "pt", messages: pt, timeZone: "America/Sao_Paulo", children: elemento });
  return renderToStaticMarkup(provedor).replace(/\u00a0|\u202f/g, " ");
}

function conversao(minimo: bigint, estrito: boolean, valorBRL6: bigint): string {
  return html(
    createElement(ConversaoDoPedido, {
      valorBRL6,
      minimo,
      estrito,
      precoCotaUSD6: 10_200_000n,
      cambioBRLporUSD6: 5_000_000n,
      dataISO: "2026-11-30",
      locale: "pt",
    }),
  );
}

describe("cotasInteirasDoPedido (o mesmo número no pedido e no resultado)", () => {
  it("arredonda para baixo: quem tem pelo menos 1.176,47 cotas tem pelo menos 1.176", () => {
    expect(cotasInteirasDoPedido(MINIMO_ALUGUEL, false, "pt")).toBe("1.176");
    expect(cotasInteirasDoPedido(1_177_000_000n, false, "pt")).toBe("1.177");
    expect(cotasInteirasDoPedido(999_999n, false, "pt")).toBe("0");
  });

  it("no \"mais de\", tira a unidade a mais antes: 19.607, e não 19.608", () => {
    expect(cotasInteirasDoPedido(MINIMO_QUALIFICADO, true, "pt")).toBe("19.607");
    expect(cotasInteirasDoPedido(MINIMO_QUALIFICADO, true, "en")).toBe("19,607");
  });
});

describe("ConversaoDoPedido", () => {
  it("o pedido de aluguel diz cerca de 1.176 cotas, como o resultado", () => {
    const texto = conversao(MINIMO_ALUGUEL, false, 60_000_000_000n);
    expect(texto).toContain("cerca de 1.176 cotas");
    expect(texto).not.toContain("1.177");
  });

  it("o pedido de mais de R$ 1 milhão diz cerca de 19.607 cotas", () => {
    const texto = conversao(MINIMO_QUALIFICADO, true, 1_000_000_000_000n);
    expect(texto).toContain("cerca de 19.607 cotas");
    expect(texto).not.toContain("19.608");
  });

  it("não traz o atalho do preço: ele fica só nos atalhos do pedido", () => {
    expect(conversao(MINIMO_ALUGUEL, false, 60_000_000_000n)).not.toContain("<a ");
    const atalhos = html(createElement(AtalhosDoPedido, { foto: FOTO, preco: PRECO }));
    expect(atalhos.split(PRECO).length - 1).toBe(1);
    expect(atalhos.split(FOTO).length - 1).toBe(1);
  });
});
