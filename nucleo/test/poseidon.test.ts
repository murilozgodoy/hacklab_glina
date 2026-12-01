import { describe, expect, it, vi } from "vitest";
import { poseidon2 } from "../src/poseidon";

// Simula uma falha passageira na carga do bb.js (WASM que não baixou, falta de memória).
// Com falhasRestantes = 0, o bb.js de verdade é usado sem mudança.
const estado = vi.hoisted(() => ({ falhasRestantes: 0 }));

vi.mock("@aztec-foundation/bb.js", async (original) => {
  const real = await original<typeof import("@aztec-foundation/bb.js")>();
  return {
    ...real,
    BarretenbergSync: {
      initSingleton: (...args: Parameters<typeof real.BarretenbergSync.initSingleton>) => {
        if (estado.falhasRestantes > 0) {
          estado.falhasRestantes--;
          return Promise.reject(new Error("falha passageira ao carregar o WASM"));
        }
        return real.BarretenbergSync.initSingleton(...args);
      },
    },
  };
});

const P2_1_2 = 0x038682aa1cb5ae4e0a3f13da432a95c77c5c111f6f030faf9cad641ce1ed7383n;

describe("poseidon2 (bb.js)", () => {
  it("bate com o Noir: Poseidon2(1, 2)", async () => {
    // Valor impresso pelo noir-lang/poseidon v0.4.0 em 30/11.
    expect(await poseidon2([1n, 2n])).toBe(P2_1_2);
  });

  it("recusa valor fora do campo BN254", async () => {
    await expect(poseidon2([-1n, 2n])).rejects.toThrow();
    await expect(poseidon2([2n ** 254n, 2n])).rejects.toThrow();
  });

  it("volta a funcionar depois de uma falha passageira na inicialização do bb.js", async () => {
    // Módulo novo, sem a instância que os testes acima já abriram.
    vi.resetModules();
    const novo = await import("../src/poseidon");
    estado.falhasRestantes = 1;
    await expect(novo.poseidon2([1n, 2n])).rejects.toThrow(/falha passageira/);
    // Segunda tentativa: o bb.js já consegue iniciar. A falha não pode ficar guardada (achado da revisão de 30/11).
    expect(await novo.poseidon2([1n, 2n])).toBe(P2_1_2);
  });
});
