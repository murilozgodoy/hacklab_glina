import { describe, expect, it } from "vitest";
import { diasUteisEntre } from "../src/dias-uteis";

// 2026: 04/12 é sexta, 05 sábado, 06 domingo, 07 segunda.
describe("diasUteisEntre", () => {
  it("mesmo dia é zero", () => {
    expect(diasUteisEntre("2026-12-04", "2026-12-04")).toBe(0);
  });

  it("de sexta para segunda é um dia útil", () => {
    expect(diasUteisEntre("2026-12-04", "2026-12-05")).toBe(0);
    expect(diasUteisEntre("2026-12-04", "2026-12-06")).toBe(0);
    expect(diasUteisEntre("2026-12-04", "2026-12-07")).toBe(1);
  });

  it("conta só de segunda a sexta", () => {
    expect(diasUteisEntre("2026-12-01", "2026-12-02")).toBe(1);
    expect(diasUteisEntre("2026-12-03", "2026-12-07")).toBe(2);
    expect(diasUteisEntre("2026-11-30", "2026-12-14")).toBe(10);
  });

  it("data no futuro é zero", () => {
    expect(diasUteisEntre("2026-12-07", "2026-12-04")).toBe(0);
  });

  it("data inválida é NaN", () => {
    expect(diasUteisEntre("02/12/2026", "2026-12-04")).toBeNaN();
    expect(diasUteisEntre("2026-12-04", "amanhã")).toBeNaN();
  });
});
