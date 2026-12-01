import { describe, expect, it } from "vitest";
import { CODIGO_MOTIVO, MAX_FOLHAS } from "../src";

describe("núcleo: estrutura base", () => {
  it("árvore de profundidade 8 tem 256 posições", () => {
    expect(MAX_FOLHAS).toBe(256);
  });

  it("códigos de motivo são distintos", () => {
    const codigos = Object.values(CODIGO_MOTIVO);
    expect(new Set(codigos).size).toBe(codigos.length);
  });
});
