// Testes da árvore de Merkle (seção 5.2 do CLAUDE.md, ADRs 0010 e 0022).
// O hash vem de src/poseidon.ts; os vetores cruzados com o Noir estão em vetores.test.ts.

import { describe, expect, it } from "vitest";
import { MAX_FOLHAS, MODULO_BN254 } from "../src/constantes";
import { poseidon2 } from "../src/poseidon";
import {
  caminho,
  folha,
  montarArvore,
  posicao,
  raiz,
  raizPeloCaminho,
  type EntradaFolha,
} from "../src/arvore";

/** n entradas com impressões pseudoaleatórias, mas fixas, e saldos distintos. */
async function entradasDeTeste(n: number, semente = 7n): Promise<EntradaFolha[]> {
  const entradas: EntradaFolha[] = [];
  for (let i = 0; i < n; i++) {
    entradas.push({ impressao: await poseidon2([semente, BigInt(i)]), saldo: BigInt(i + 1) * 1_000_000n });
  }
  return entradas;
}

describe("árvore", () => {
  it("árvore vazia: 256 zeros e a raiz é Poseidon2 de zeros, subindo 8 níveis", async () => {
    const arvore = await montarArvore([]);
    expect(arvore.niveis[0]).toHaveLength(256);
    expect(arvore.niveis[0]!.every((x) => x === 0n)).toBe(true);

    let z = 0n;
    for (let k = 0; k < 8; k++) z = await poseidon2([z, z]);
    expect(raiz(arvore)).toBe(z);
  });

  it("tem 9 níveis: 256, 128, ..., 1", async () => {
    const arvore = await montarArvore(await entradasDeTeste(3));
    expect(arvore.niveis.map((n) => n.length)).toEqual([256, 128, 64, 32, 16, 8, 4, 2, 1]);
  });

  it("folhas reais ordenadas por impressão nas posições 0..n-1; o resto é zero", async () => {
    const entradas = await entradasDeTeste(5);
    const embaralhadas = [entradas[3]!, entradas[0]!, entradas[4]!, entradas[1]!, entradas[2]!];
    const arvore = await montarArvore(embaralhadas);
    const ordenadas = [...entradas].sort((a, b) => (a.impressao < b.impressao ? -1 : a.impressao > b.impressao ? 1 : 0));

    for (let i = 0; i < ordenadas.length; i++) {
      const e = ordenadas[i]!;
      expect(arvore.niveis[0]![i]).toBe(await folha(e.impressao, e.saldo));
      expect(posicao(arvore, e.impressao)).toBe(i);
    }
    expect(arvore.niveis[0]!.slice(5).every((x) => x === 0n)).toBe(true);
    expect(raiz(arvore)).toBe(raiz(await montarArvore(ordenadas)));
  });

  it("ordena como inteiro, não como texto", async () => {
    // Como texto, "0x9..." viria depois de "0x1...0" com mais dígitos; como inteiro, 9 < 16.
    const arvore = await montarArvore([
      { impressao: 16n, saldo: 1n },
      { impressao: 9n, saldo: 2n },
      { impressao: MODULO_BN254 - 1n, saldo: 3n },
    ]);
    expect(arvore.entradas.map((e) => e.impressao)).toEqual([9n, 16n, MODULO_BN254 - 1n]);
  });

  it("o caminho de cada folha leva de volta à raiz (7 folhas)", async () => {
    const arvore = await montarArvore(await entradasDeTeste(7));
    const r = raiz(arvore);
    for (let i = 0; i < 7; i++) {
      expect(await raizPeloCaminho(arvore.niveis[0]![i]!, i, caminho(arvore, i))).toBe(r);
    }
  });

  it("árvore cheia: 256 folhas aceitas e todos os caminhos levam à raiz", async () => {
    const arvore = await montarArvore(await entradasDeTeste(MAX_FOLHAS));
    const r = raiz(arvore);
    for (let i = 0; i < MAX_FOLHAS; i++) {
      expect(await raizPeloCaminho(arvore.niveis[0]![i]!, i, caminho(arvore, i))).toBe(r);
    }
  }, 60_000);

  it("257 folhas são recusadas", async () => {
    await expect(montarArvore(await entradasDeTeste(MAX_FOLHAS + 1))).rejects.toThrow(/256/);
  });

  it("o caminho com o índice errado não chega à raiz (ordem dos bits)", async () => {
    const arvore = await montarArvore(await entradasDeTeste(3));
    const f2 = arvore.niveis[0]![2]!;
    const cam = caminho(arvore, 2);
    expect(await raizPeloCaminho(f2, 2, cam)).toBe(raiz(arvore));
    // 2 = 0b00000010; com os bits invertidos seria 0b01000000 = 64
    expect(await raizPeloCaminho(f2, 64, cam)).not.toBe(raiz(arvore));
  });

  it("muda a raiz quando um saldo muda (foto adulterada)", async () => {
    const entradas = await entradasDeTeste(3);
    const adulteradas = entradas.map((e, i) => (i === 1 ? { ...e, saldo: e.saldo + 1n } : e));
    expect(raiz(await montarArvore(adulteradas))).not.toBe(raiz(await montarArvore(entradas)));
  });

  it("recusa impressão repetida", async () => {
    const [a] = await entradasDeTeste(1);
    await expect(montarArvore([a!, { ...a!, saldo: 1n }])).rejects.toThrow(/repetida/);
  });

  it("recusa impressão fora do campo e saldo fora de u64", async () => {
    await expect(montarArvore([{ impressao: MODULO_BN254, saldo: 1n }])).rejects.toThrow();
    await expect(montarArvore([{ impressao: 5n, saldo: -1n }])).rejects.toThrow();
    await expect(montarArvore([{ impressao: 5n, saldo: 2n ** 64n }])).rejects.toThrow();
    await expect(montarArvore([{ impressao: 5n, saldo: 2n ** 64n - 1n }])).resolves.toBeDefined();
  });

  it("caminho: índice fora de 0..255 é recusado e o caminho tem 8 irmãos", async () => {
    const arvore = await montarArvore(await entradasDeTeste(3));
    expect(caminho(arvore, 0)).toHaveLength(8);
    expect(() => caminho(arvore, -1)).toThrow();
    expect(() => caminho(arvore, 256)).toThrow();
    expect(() => caminho(arvore, 1.5)).toThrow();
  });

  it("raizPeloCaminho recusa caminho que não tem 8 irmãos", async () => {
    await expect(raizPeloCaminho(1n, 0, [0n, 0n])).rejects.toThrow(/8/);
  });

  it("posicao recusa impressão que não está na foto", async () => {
    const arvore = await montarArvore(await entradasDeTeste(3));
    expect(() => posicao(arvore, 123n)).toThrow();
  });
});
