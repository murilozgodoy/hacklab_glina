// Árvore cheia (256 folhas) contra o Noir (revisão do circuito de 01/12).
//
// O vetor cruzado (vetores.test.ts) só compara src/arvore.ts com o circuito numa árvore de 3 folhas,
// na posição 2. Aqui, as funções de produção (folha, caminho, raizPeloCaminho) são conferidas contra
// os números que o próprio Noir calculou em circuits/src/testes.nr (ARVORE_CHEIA_RAIZ e
// ARVORE_CHEIA_CAMINHO_213), numa árvore com bits altos no índice, segredo p - 1, saldo 0, 2^63 e 2^64 - 1.
import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MODULO_BN254, PROFUNDIDADE_ARVORE } from "../src/constantes";
import { caminho, folha, raizPeloCaminho, type Arvore } from "../src/arvore";
import { impressao, poseidon2 } from "../src/poseidon";

const TESTES_NR = fileURLToPath(new URL("../../circuits/src/testes.nr", import.meta.url));

/** Lê do arquivo do Noir, para os dois lados nunca guardarem cópias diferentes do mesmo número. */
function doNoir() {
  const texto = readFileSync(TESTES_NR, "utf8");
  const raiz = texto.match(/ARVORE_CHEIA_RAIZ: Field = (0x[0-9a-f]+);/);
  const bloco = texto.match(/ARVORE_CHEIA_CAMINHO_213: \[Field; 8\] = \[([^\]]+)\]/);
  if (!raiz || !bloco) throw new Error("constantes da árvore cheia não encontradas em testes.nr");
  const caminho213 = [...bloco[1]!.matchAll(/0x[0-9a-f]+/g)].map((m) => BigInt(m[0]));
  return { raiz: BigInt(raiz[1]!), caminho213 };
}

// Mesmos segredos e saldos de segredo_de e saldo_de em circuits/src/testes.nr.
const segredoDe = (i: number) => (i === 255 ? MODULO_BN254 - 1n : 1000n + BigInt(i));
function saldoDe(i: number): bigint {
  if (i === 255) return 2n ** 64n - 1n;
  if (i === 170) return 2n ** 63n;
  if (i === 128) return 0n;
  if (i === 100) return 2_500_000_000n;
  if (i === 101) return 20_000_000_000n;
  return BigInt(i) * 1_000_000n;
}

describe("árvore cheia: src/arvore.ts dá os mesmos números que o circuito", () => {
  const noir = doNoir();
  let arvore: Arvore;
  let folhas: bigint[];

  beforeAll(async () => {
    // As folhas saem da função de produção; a disposição (posição i = segredo i) é a do teste do Noir.
    folhas = [];
    for (let i = 0; i < 256; i++) folhas.push(await folha(await impressao(segredoDe(i)), saldoDe(i)));
    const niveis: bigint[][] = [folhas];
    for (let k = 0; k < PROFUNDIDADE_ARVORE; k++) {
      const abaixo = niveis[k]!;
      const acima: bigint[] = [];
      for (let i = 0; i < abaixo.length; i += 2) acima.push(await poseidon2([abaixo[i]!, abaixo[i + 1]!]));
      niveis.push(acima);
    }
    arvore = { niveis, entradas: [] };
  }, 60_000);

  it("a raiz é a do Noir", () => {
    expect(arvore.niveis[PROFUNDIDADE_ARVORE]![0]).toBe(noir.raiz);
  });

  it("caminho() da posição 213 (bit 7 ligado) é o do Noir", () => {
    expect(caminho(arvore, 213)).toEqual(noir.caminho213);
  });

  it("raizPeloCaminho() chega na raiz do Noir a partir de todas as 256 posições", async () => {
    for (let i = 0; i < 256; i++) {
      expect(await raizPeloCaminho(folhas[i]!, i, caminho(arvore, i))).toBe(noir.raiz);
    }
  });

  it("e não chega com o índice de outra posição (213 apresentado como 85: só o bit 7 muda)", async () => {
    expect(await raizPeloCaminho(folhas[213]!, 85, caminho(arvore, 213))).not.toBe(noir.raiz);
  });
});
