// As constantes de domínio existem em dois lugares: TypeScript e Noir.
// Este teste lê o arquivo do circuito e falha se os valores divergirem (ADR 0022).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { DOM_IMPRESSAO, DOM_NULLIFIER, PROFUNDIDADE_ARVORE } from "../src/constantes";

const noir = readFileSync(new URL("../../circuits/src/constantes.nr", import.meta.url), "utf8");

function valorNoir(nome: string): bigint {
  const m = noir.match(new RegExp(`pub global ${nome}: \\w+ = (\\d+);`));
  if (!m) throw new Error(`${nome} não encontrado em circuits/src/constantes.nr`);
  return BigInt(m[1]!);
}

describe("constantes iguais no TypeScript e no Noir", () => {
  it("DOM_IMPRESSAO", () => expect(valorNoir("DOM_IMPRESSAO")).toBe(DOM_IMPRESSAO));
  it("DOM_NULLIFIER", () => expect(valorNoir("DOM_NULLIFIER")).toBe(DOM_NULLIFIER));
  it("PROFUNDIDADE", () => expect(valorNoir("PROFUNDIDADE")).toBe(BigInt(PROFUNDIDADE_ARVORE)));
  it("domínios diferentes entre si", () => expect(DOM_IMPRESSAO).not.toBe(DOM_NULLIFIER));
});
