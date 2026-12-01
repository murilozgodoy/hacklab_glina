import { describe, expect, it } from "vitest";
import { poseidon2 } from "../src/poseidon";

describe("poseidon2 (bb.js)", () => {
  it("bate com o Noir: Poseidon2(1, 2)", async () => {
    // Valor impresso pelo noir-lang/poseidon v0.4.0 em 30/11.
    expect(await poseidon2([1n, 2n])).toBe(
      0x038682aa1cb5ae4e0a3f13da432a95c77c5c111f6f030faf9cad641ce1ed7383n,
    );
  });

  it("recusa valor fora do campo BN254", async () => {
    await expect(poseidon2([-1n, 2n])).rejects.toThrow();
    await expect(poseidon2([2n ** 254n, 2n])).rejects.toThrow();
  });
});
