// Paridade dos idiomas (seção 4.9 e seção 8, item 11): en e es com as mesmas chaves do pt.
// Descobre sozinho os catálogos: web/messages/<idioma>.json e web/messages/<pasta>/<idioma>.json.
// Enquanto en ou es estiver vazio ({}), o teste fica marcado como pendente (a tela cai no português),
// mas só até o pt.json congelar (quinta, 03/12, 14h em Brasília; seção 4.9). Depois disso, catálogo
// vazio é falha. Preenchido, exige todas as chaves e os mesmos parâmetros (com o tipo) de cada frase.
import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parse, TYPE, type MessageFormatElement } from "@formatjs/icu-messageformat-parser";

const RAIZ = join(__dirname, "../../messages");
const IDIOMAS = ["en", "es"] as const;
/** Quando o pt.json congela e en e es passam a ser obrigatórios (seção 4.9). */
const CONGELAMENTO = new Date("2026-12-03T14:00:00-03:00");
const podeFicarVazio = (agora: Date) => agora < CONGELAMENTO;

type Arvore = { [k: string]: string | Arvore };

function ler(caminho: string): Arvore {
  return JSON.parse(readFileSync(caminho, "utf8")) as Arvore;
}

function folhas(no: Arvore, prefixo = ""): Map<string, string> {
  const saida = new Map<string, string>();
  for (const [k, v] of Object.entries(no)) {
    const chave = prefixo ? `${prefixo}.${k}` : k;
    if (typeof v === "string") saida.set(chave, v);
    else for (const [ck, cv] of folhas(v, chave)) saida.set(ck, cv);
  }
  return saida;
}

const TIPO: Record<number, string> = {
  [TYPE.argument]: "texto",
  [TYPE.number]: "numero",
  [TYPE.date]: "data",
  [TYPE.time]: "hora",
  [TYPE.select]: "select",
  [TYPE.plural]: "plural",
};

/**
 * Parâmetros de uma frase ICU, com o tipo: "quantidade:texto", "n:plural", "situacao:select".
 * Usa o leitor oficial do ICU (o mesmo formato do next-intl): o texto de dentro dos ramos e o
 * que está entre aspas não contam como parâmetro, e `{n}` é diferente de `{n, plural, ...}`.
 */
function parametros(frase: string): string[] {
  const achados = new Set<string>();
  const visitar = (nos: MessageFormatElement[]) => {
    for (const no of nos) {
      if (no.type in TIPO) achados.add(`${(no as { value: string }).value}:${TIPO[no.type]}`);
      if ("options" in no) for (const op of Object.values(no.options)) visitar(op.value);
      if ("children" in no) visitar(no.children);
    }
  };
  visitar(parse(frase));
  return [...achados].sort();
}

/** Grupos de catálogo: "" (raiz) e cada subpasta que tem um pt.json. */
const grupos = [
  "",
  ...readdirSync(RAIZ).filter((d) => statSync(join(RAIZ, d)).isDirectory() && existsSync(join(RAIZ, d, "pt.json"))),
];

describe("catálogos encontrados", () => {
  it("cada grupo tem pt, en e es", () => {
    for (const g of grupos) {
      for (const idioma of ["pt", ...IDIOMAS]) expect(existsSync(join(RAIZ, g, `${idioma}.json`)), `${g}/${idioma}.json`).toBe(true);
    }
  });

  it("todo grupo é carregado em i18n/request.ts (senão a tradução nunca chega à tela)", () => {
    const request = readFileSync(join(__dirname, "../../i18n/request.ts"), "utf8");
    for (const g of grupos.filter((g) => g !== "")) {
      expect(request, `messages/${g}/pt.json`).toContain(`../messages/${g}/pt.json`);
      expect(request, `messages/${g}/<idioma>.json`).toContain(`../messages/${g}/\${locale}.json`);
    }
  });

  it("nenhum bloco do topo aparece em dois grupos (um sobrescreveria o outro)", () => {
    const dono = new Map<string, string>();
    for (const g of grupos) {
      for (const bloco of Object.keys(ler(join(RAIZ, g, "pt.json")))) {
        expect(dono.get(bloco), `bloco "${bloco}" em "${dono.get(bloco)}" e "${g}"`).toBeUndefined();
        dono.set(bloco, g);
      }
    }
  });
});

for (const g of grupos) {
  const nome = g === "" ? "messages" : `messages/${g}`;
  const pt = folhas(ler(join(RAIZ, g, "pt.json")));

  describe(`paridade de ${nome}`, () => {
    for (const idioma of IDIOMAS) {
      const outro = folhas(ler(join(RAIZ, g, `${idioma}.json`)));
      const pendente = outro.size === 0 && podeFicarVazio(new Date());

      it.skipIf(outro.size > 0)(`${idioma}: catálogo preenchido depois do congelamento do pt.json`, () => {
        expect(podeFicarVazio(new Date()), `${nome}/${idioma}.json ainda vazio depois de ${CONGELAMENTO.toISOString()}`).toBe(
          true,
        );
      });

      it.skipIf(pendente)(`${idioma}: as mesmas chaves do pt`, () => {
        const faltando = [...pt.keys()].filter((k) => !outro.has(k));
        const sobrando = [...outro.keys()].filter((k) => !pt.has(k));
        expect({ faltando, sobrando }).toEqual({ faltando: [], sobrando: [] });
      });

      it.skipIf(pendente)(`${idioma}: os mesmos parâmetros em cada frase`, () => {
        const diferentes = [...pt.entries()]
          .filter(([k]) => outro.has(k))
          .filter(([k, v]) => parametros(v).join() !== parametros(outro.get(k)!).join())
          .map(([k]) => k);
        expect(diferentes).toEqual([]);
      });
    }
  });
}

describe("leitor de parâmetros (base da paridade)", () => {
  it("acha parâmetros simples, de plural e de select, com o tipo", () => {
    expect(parametros("Você recebeu {n, plural, one {{quantidade} cota} other {{quantidade} cotas}} de {contraparte}.")).toEqual([
      "contraparte:texto",
      "n:plural",
      "quantidade:texto",
    ]);
    expect(parametros("{situacao, select, ATRASADO {tem {dias} dias.} other {inválida}}")).toEqual([
      "dias:texto",
      "situacao:select",
    ]);
  });

  it("texto dos ramos e entre aspas não é parâmetro (tradução certa não falha)", () => {
    expect(parametros("{quantidade} {n, plural, one {cota} other {cotas}}")).toEqual(
      parametros("{quantidade} {n, plural, one {share} other {shares}}"),
    );
    expect(parametros("{x, select, a {sim, claro} other {não}}")).toEqual(["x:select"]);
    expect(parametros("Escreva '{nome}' assim")).toEqual([]);
  });

  it("o mesmo nome com outro tipo é diferença (tradução errada falha)", () => {
    expect(parametros("{n, plural, one {# cota} other {# cotas}}")).not.toEqual(parametros("{n} shares"));
  });

  it("catálogo vazio só é aceito até o congelamento do pt.json", () => {
    expect(podeFicarVazio(new Date("2026-12-03T13:59:00-03:00"))).toBe(true);
    expect(podeFicarVazio(new Date("2026-12-03T14:00:00-03:00"))).toBe(false);
  });
});

describe("frases em português", () => {
  it("toda frase dos catálogos pt é ICU válido (o next-intl consegue montar)", () => {
    for (const g of grupos) {
      for (const [chave, frase] of folhas(ler(join(RAIZ, g, "pt.json")))) {
        expect(() => parse(frase), `${g || "messages"}: ${chave}`).not.toThrow();
      }
    }
  });
});
