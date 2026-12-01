// Teste de vetor cruzado TypeScript × Noir (seção 5.2 do CLAUDE.md, ADRs 0010 e 0022).
//
// Três garantias:
//   1. O TypeScript (bb.js via src/poseidon.ts) recalcula os números de circuits/vetores.json.
//   2. circuits/src/vetores.nr tem exatamente os mesmos números do vetores.json, então ninguém
//      "conserta" o nargo test editando o .nr à mão.
//   3. Uma referência que não fomos nós que geramos: Poseidon2(4, 8), publicado nos testes do bb.js.
// O lado Noir recalcula os mesmos números em circuits/src/vetor_cruzado.nr (nargo test).

import { readFileSync } from "node:fs";
import { BN254_FR_MODULUS } from "@aztec-foundation/bb.js";
import { describe, expect, it } from "vitest";
import { MODULO_BN254 } from "../src/constantes";
import { impressao, nullifier, poseidon2 } from "../src/poseidon";
import { caminho, folha, montarArvore, raiz, raizPeloCaminho } from "../src/arvore";

type Vetores = {
  versoes: Record<string, string>;
  casos: {
    poseidon2_1_2: { entradas: [string, string]; saida: string };
    poseidon2_5_entradas: { entradas: string[]; saida: string };
    impressao: { segredo: string; saida: string };
    folha: { impressao: string; saldo: string; saida: string };
    nullifier: { segredo: string; desafio: string; saida: string };
    arvore_vazia: { raiz: string };
    arvore_3_folhas: {
      folhas: { segredo: string; impressao: string; saldo: string }[];
      raiz: string;
      folha_2: { indice: number; folha: string; caminho: string[] };
    };
  };
};

const vetores: Vetores = JSON.parse(readFileSync(new URL("../../circuits/vetores.json", import.meta.url), "utf8"));
const c = vetores.casos;
const B = (x: string) => BigInt(x);

describe("Poseidon2 do bb.js: referência externa", () => {
  it("Poseidon2(4, 8) é o valor publicado nos testes do próprio bb.js 6.0.0", async () => {
    // Fonte: node_modules/@aztec-foundation/bb.js/src/barretenberg/__snapshots__/poseidon.test.ts.snap
    expect(await poseidon2([4n, 8n])).toBe(0x2bcaeb6d58bb38baf753d58c3c96618fea82163345295eb40e88344eeb0ce2a1n);
  });

  it("o módulo do campo do núcleo é o mesmo do bb.js", () => {
    expect(MODULO_BN254).toBe(BN254_FR_MODULUS);
  });
});

describe("vetores.json recalculado no TypeScript", () => {
  it("Poseidon2(1, 2)", async () => {
    expect(await poseidon2(c.poseidon2_1_2.entradas.map(B))).toBe(B(c.poseidon2_1_2.saida));
  });

  it("Poseidon2 com 5 entradas (forma do desafio)", async () => {
    expect(c.poseidon2_5_entradas.entradas).toHaveLength(5);
    expect(await poseidon2(c.poseidon2_5_entradas.entradas.map(B))).toBe(B(c.poseidon2_5_entradas.saida));
  });

  it("impressão de um segredo fixo", async () => {
    expect(await impressao(B(c.impressao.segredo))).toBe(B(c.impressao.saida));
  });

  it("folha", async () => {
    expect(await folha(B(c.folha.impressao), B(c.folha.saldo))).toBe(B(c.folha.saida));
  });

  it("nullifier (3 entradas), com o desafio do caso de 5 entradas", async () => {
    expect(c.nullifier.desafio).toBe(c.poseidon2_5_entradas.saida);
    expect(await nullifier(B(c.nullifier.segredo), B(c.nullifier.desafio))).toBe(B(c.nullifier.saida));
  });

  it("raiz da árvore vazia", async () => {
    expect(raiz(await montarArvore([]))).toBe(B(c.arvore_vazia.raiz));
  });

  it("árvore com 3 folhas: impressões, raiz, folha 2 e caminho", async () => {
    const a3 = c.arvore_3_folhas;
    for (const f of a3.folhas) expect(await impressao(B(f.segredo))).toBe(B(f.impressao));

    const arvore = await montarArvore(a3.folhas.map((f) => ({ impressao: B(f.impressao), saldo: B(f.saldo) })));
    expect(raiz(arvore)).toBe(B(a3.raiz));
    expect(arvore.niveis[0]![a3.folha_2.indice]).toBe(B(a3.folha_2.folha));
    expect(caminho(arvore, a3.folha_2.indice)).toEqual(a3.folha_2.caminho.map(B));
    expect(await raizPeloCaminho(B(a3.folha_2.folha), a3.folha_2.indice, a3.folha_2.caminho.map(B))).toBe(B(a3.raiz));
  });
});

// ---------------------------------------------------------------------------
// circuits/src/vetores.nr igual ao vetores.json

const nr = readFileSync(new URL("../../circuits/src/vetores.nr", import.meta.url), "utf8");

/** Lê `pub global NOME: TIPO = VALOR;` (VALOR número ou lista [..]) do vetores.nr. */
function globaisDoNoir(texto: string): Map<string, bigint | bigint[]> {
  const globais = new Map<string, bigint | bigint[]>();
  const padrao = /pub global (\w+):\s*[^=]+=\s*(\[[^\]]*\]|[^;]+);/g;
  for (const m of texto.matchAll(padrao)) {
    const valor = m[2]!.trim();
    globais.set(
      m[1]!,
      valor.startsWith("[")
        ? valor
            .slice(1, -1)
            .split(",")
            .map((x) => x.trim())
            .filter((x) => x.length > 0)
            .map((x) => BigInt(x.replace(/_/g, "")))
        : BigInt(valor.replace(/_/g, "")),
    );
  }
  return globais;
}

const a3 = c.arvore_3_folhas;
const esperado: Record<string, bigint | bigint[]> = {
  P2_1_2: B(c.poseidon2_1_2.saida),
  P2_5_ENTRADAS: c.poseidon2_5_entradas.entradas.map(B),
  P2_5_SAIDA: B(c.poseidon2_5_entradas.saida),
  IMPRESSAO_SEGREDO: B(c.impressao.segredo),
  IMPRESSAO_SAIDA: B(c.impressao.saida),
  FOLHA_IMPRESSAO: B(c.folha.impressao),
  FOLHA_SALDO: B(c.folha.saldo),
  FOLHA_SAIDA: B(c.folha.saida),
  NULLIFIER_SEGREDO: B(c.nullifier.segredo),
  NULLIFIER_DESAFIO: B(c.nullifier.desafio),
  NULLIFIER_SAIDA: B(c.nullifier.saida),
  RAIZ_VAZIA: B(c.arvore_vazia.raiz),
  ARVORE3_SEGREDOS: a3.folhas.map((f) => B(f.segredo)),
  ARVORE3_IMPRESSOES: a3.folhas.map((f) => B(f.impressao)),
  ARVORE3_SALDOS: a3.folhas.map((f) => B(f.saldo)),
  ARVORE3_RAIZ: B(a3.raiz),
  FOLHA2_INDICE: BigInt(a3.folha_2.indice),
  FOLHA2_FOLHA: B(a3.folha_2.folha),
  FOLHA2_CAMINHO: a3.folha_2.caminho.map(B),
};

describe("circuits/src/vetores.nr igual ao circuits/vetores.json", () => {
  const globais = globaisDoNoir(nr);

  it("tem exatamente as constantes esperadas, nem mais nem menos", () => {
    expect([...globais.keys()].sort()).toEqual(Object.keys(esperado).sort());
  });

  for (const [nome, valor] of Object.entries(esperado)) {
    it(nome, () => expect(globais.get(nome)).toEqual(valor));
  }
});
