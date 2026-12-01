// Bloco "Cota de sempre × cota no registro público" do explicador (rota /): existe nos três
// idiomas, é honesto sobre o que o registro não mostra (seção 3.3) e não usa as palavras
// proibidas da tela principal (seção 4.2).
import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import pt from "../../messages/explicador/pt.json";
import en from "../../messages/explicador/en.json";
import es from "../../messages/explicador/es.json";
import { LINHAS_DO_COMPARATIVO, O_QUE_NAO_MUDA } from "../../app/[locale]/_explicador/comparativo";

function textos(no: unknown, prefixo = ""): [string, string][] {
  if (typeof no === "string") return [[prefixo, no]];
  return Object.entries(no as Record<string, unknown>).flatMap(([k, v]) => textos(v, prefixo ? `${prefixo}.${k}` : k));
}

function tradutor(locale: string, catalogo: unknown) {
  return createTranslator({
    locale,
    messages: catalogo as Record<string, string>,
    onError: (erro) => {
      throw erro;
    },
  }) as unknown as (chave: string) => string;
}

/** O bloco do comparativo dentro de um catálogo, ou vazio se ainda não existir. */
function bloco(catalogo: unknown): unknown {
  return (catalogo as { explicador: { comparativo?: unknown } }).explicador.comparativo ?? {};
}

/** Todas as chaves que a tela pede ao catálogo para montar o bloco. */
const CHAVES = [
  "titulo",
  "intro",
  "colunas.sempre",
  "colunas.registro",
  ...LINHAS_DO_COMPARATIVO.flatMap((l) => [`linhas.${l}.pergunta`, `linhas.${l}.sempre`, `linhas.${l}.registro`]),
  "naoMuda.titulo",
  "naoMuda.explica",
  ...O_QUE_NAO_MUDA.map((i) => `naoMuda.${i}`),
  "naoMuda.direitos",
  "fecho.texto",
  "fecho.link",
].map((c) => `explicador.comparativo.${c}`);

const CATALOGOS = { pt, en, es } as const;

describe("comparativo: cota de sempre × cota no registro público", () => {
  for (const [idioma, catalogo] of Object.entries(CATALOGOS)) {
    it(`${idioma}: o bloco existe e toda chave que a tela usa tem texto`, () => {
      const t = tradutor(idioma, catalogo);
      for (const chave of CHAVES) expect(t(chave).trim().length, chave).toBeGreaterThan(2);
    });
  }

  it("quatro perguntas, na ordem combinada", () => {
    expect(LINHAS_DO_COMPARATIVO).toEqual(["onde", "quem", "como", "mexer"]);
  });

  it("é honesto: o registro não mostra pagamento, lastro nem rendimento, e os direitos ficam fora dele", () => {
    const t = tradutor("pt", pt);
    expect(t("explicador.comparativo.naoMuda.pagamento")).toMatch(/pagamento/i);
    expect(t("explicador.comparativo.naoMuda.lastro")).toMatch(/lastro/i);
    expect(t("explicador.comparativo.naoMuda.rendimento")).toMatch(/rend/i);
    expect(t("explicador.comparativo.naoMuda.direitos")).toMatch(/fora do registro/i);
  });

  it("pt: nenhuma palavra proibida da seção 4.2 nos textos novos", () => {
    const proibidas = /\b(zero-knowledge|zk|merkle|prova|provas|hash|nullifier|circuito|token|tokens|wallet)\b/i;
    const lidos = textos(bloco(pt));
    expect(lidos.length).toBeGreaterThan(0);
    for (const [chave, texto] of lidos) expect(`${chave}: ${texto}`).not.toMatch(proibidas);
  });

  it("en e es: nenhuma palavra técnica equivalente nos textos novos", () => {
    const proibidas =
      /\b(zero-knowledge|zk|merkle|proof|proofs|prueba|pruebas|hash|nullifier|circuit|circuito|token|tokens|wallet|wallets|billetera)\b/i;
    for (const catalogo of [en, es]) {
      const lidos = textos(bloco(catalogo));
      expect(lidos.length).toBeGreaterThan(0);
      for (const [chave, texto] of lidos) expect(`${chave}: ${texto}`).not.toMatch(proibidas);
    }
  });

  it("não promete retorno nem recomenda (seção 7.3)", () => {
    const recomenda =
      /\b(recomend|aconselh|invista|compre|vale a pena|rentabilidade garantida|rendimento garantido|garante retorno|guaranteed|recommend|invest now)/i;
    for (const catalogo of Object.values(CATALOGOS)) {
      for (const [chave, texto] of textos(bloco(catalogo))) expect(`${chave}: ${texto}`).not.toMatch(recomenda);
    }
  });
});
