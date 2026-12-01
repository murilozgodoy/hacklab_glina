// Paridade dos idiomas (seção 4.9 e seção 8, item 11): en e es com as mesmas chaves do pt.
// Descobre sozinho os catálogos: web/messages/<idioma>.json e web/messages/<pasta>/<idioma>.json.
// Enquanto en ou es estiver vazio ({}), o teste fica marcado como pendente (a tela cai no português);
// quando alguém preencher, passa a exigir todas as chaves e os mesmos parâmetros de cada frase.
import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const RAIZ = join(__dirname, "../../messages");
const IDIOMAS = ["en", "es"] as const;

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

/** Nomes dos parâmetros de uma frase ICU: {quantidade}, {n, plural, ...}, {situacao, select, ...}. */
function parametros(frase: string): string[] {
  return [...new Set([...frase.matchAll(/\{\s*([A-Za-z_][\w]*)\s*[,}]/g)].map((m) => m[1]!))].sort();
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
      const pendente = outro.size === 0;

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
  it("acha parâmetros simples, de plural e de select, e ignora as palavras de dentro", () => {
    expect(parametros("Você recebeu {n, plural, one {{quantidade} cota} other {{quantidade} cotas}} de {contraparte}.")).toEqual([
      "contraparte",
      "n",
      "quantidade",
    ]);
    expect(parametros("{situacao, select, ATRASADO {tem {dias} dias.} other {inválida}}")).toEqual(["dias", "situacao"]);
  });
});
