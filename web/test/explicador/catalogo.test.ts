import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import ptBase from "../../messages/pt.json";
import ptCota from "../../messages/cota/pt.json";
import ptExplicador from "../../messages/explicador/pt.json";
import { PASSOS } from "../../app/[locale]/_explicador/ciclo";

const catalogo = { ...ptBase, ...ptCota, ...ptExplicador } as Record<string, unknown>;
const t = createTranslator({
  locale: "pt",
  messages: catalogo,
  onError: (erro) => {
    throw erro;
  },
}) as unknown as (chave: string, valores?: Record<string, string | number>) => string;

function textos(no: unknown, prefixo = ""): [string, string][] {
  if (typeof no === "string") return [[prefixo, no]];
  return Object.entries(no as Record<string, unknown>).flatMap(([k, v]) => textos(v, prefixo ? `${prefixo}.${k}` : k));
}

describe("catálogo do explicador", () => {
  it("não sobrescreve blocos do site nem da /cota", () => {
    for (const bloco of Object.keys(ptExplicador)) {
      expect(Object.keys(ptBase)).not.toContain(bloco);
      expect(Object.keys(ptCota)).not.toContain(bloco);
    }
  });

  it("todo passo tem título e texto", () => {
    for (const p of PASSOS) {
      expect(t(`explicador.ciclo.passo.${p}.titulo`).length).toBeGreaterThan(3);
      expect(t(`explicador.ciclo.passo.${p}.texto`).length).toBeGreaterThan(20);
    }
    expect(t("explicador.ciclo.conta", { unidades: "100000000", cotas: "100" })).toBe(
      "O registro guarda unidades mínimas: 100000000 ÷ 1.000.000 = 100 cotas.",
    );
  });

  it("nenhuma palavra proibida da seção 4.2", () => {
    const proibidas = /\b(zero-knowledge|zk|merkle|prova|provas|hash|nullifier|circuito|token|tokens|wallet)\b/i;
    for (const [chave, texto] of textos(ptExplicador)) expect(`${chave}: ${texto}`).not.toMatch(proibidas);
  });

  it("a Lina explica e nunca recomenda", () => {
    const recomenda = /\b(recomend|aconselh|invista|compre|venda|vale a pena|rentabilidade|rendimento garantido)/i;
    for (const [chave, texto] of textos(ptExplicador)) expect(`${chave}: ${texto}`).not.toMatch(recomenda);
  });
});
