// Conversão de reais para cotas (seções 4.5 e 8 item 7 do CLAUDE.md). Dono: B (Nader).
import { describe, expect, it } from "vitest";
import { converterBRLparaCotas, valorEmBRL6, ErroConversao } from "../src/conversao";

const PRECO = 10_200_000n; // US$ 10,20
const CAMBIO = 5_000_000n; // R$ 5,00
const REAIS = 1_000_000n; // 1 real em valorBRL6

function codigoDe(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ErroConversao);
    return (e as ErroConversao).codigo;
  }
  throw new Error("deveria ter lançado ErroConversao");
}

describe("converterBRLparaCotas", () => {
  it("R$ 1.000.000 com cota a US$ 10,20 e câmbio a R$ 5,00 dá 19.607.843.138 unidades", () => {
    expect(
      converterBRLparaCotas({ valorBRL6: 1_000_000n * REAIS, precoCotaUSD6: PRECO, cambioBRLporUSD6: CAMBIO }),
    ).toBe(19_607_843_138n);
  });

  it("R$ 60.000 dá 1.176.470.589 unidades (exemplo da seção 6.3)", () => {
    expect(
      converterBRLparaCotas({ valorBRL6: 60_000n * REAIS, precoCotaUSD6: PRECO, cambioBRLporUSD6: CAMBIO }),
    ).toBe(1_176_470_589n);
  });

  it("resultado exato não é arredondado: R$ 51,00 é 1 cota", () => {
    expect(converterBRLparaCotas({ valorBRL6: 51n * REAIS, precoCotaUSD6: PRECO, cambioBRLporUSD6: CAMBIO })).toBe(
      1_000_000n,
    );
    expect(
      converterBRLparaCotas({ valorBRL6: 51_000n * REAIS, precoCotaUSD6: PRECO, cambioBRLporUSD6: CAMBIO }),
    ).toBe(1_000_000_000n);
  });

  it("resultado com fração arredonda para cima", () => {
    // R$ 100 / R$ 51 = 1,9607843137... cotas
    expect(converterBRLparaCotas({ valorBRL6: 100n * REAIS, precoCotaUSD6: PRECO, cambioBRLporUSD6: CAMBIO })).toBe(
      1_960_785n,
    );
    // o menor valor possível ainda pede pelo menos 1 unidade
    expect(converterBRLparaCotas({ valorBRL6: 1n, precoCotaUSD6: PRECO, cambioBRLporUSD6: CAMBIO })).toBe(1n);
  });

  it("estrito ('mais de'): soma uma unidade quando a conta é exata", () => {
    // R$ 51.000 são exatamente 1.000 cotas; "mais de R$ 51.000" exige 1.000,000001
    expect(
      converterBRLparaCotas({
        valorBRL6: 51_000n * REAIS,
        precoCotaUSD6: PRECO,
        cambioBRLporUSD6: CAMBIO,
        estrito: true,
      }),
    ).toBe(1_000_000_001n);
  });

  it("estrito: quando a conta tem fração, o teto já é estritamente maior", () => {
    const base = { valorBRL6: 1_000_000n * REAIS, precoCotaUSD6: PRECO, cambioBRLporUSD6: CAMBIO };
    expect(converterBRLparaCotas({ ...base, estrito: true })).toBe(19_607_843_138n);
    expect(converterBRLparaCotas({ ...base, estrito: true })).toBe(converterBRLparaCotas(base));
  });

  it("propriedade: o mínimo confirma e uma unidade abaixo não confirma", () => {
    const valores = [1n, 7n, 999_999n, 51n * REAIS, 60_000n * REAIS, 123_456_789_012n, 1_000_000n * REAIS, 10n ** 15n];
    const precos = [1n, 999_999n, 1_000_000n, PRECO, 10_333_333n, 987_654_321n];
    const cambios = [1n, 4_876_543n, CAMBIO, 5_000_001n, 6_123_457n];
    let casos = 0;
    for (const valorBRL6 of valores) {
      for (const precoCotaUSD6 of precos) {
        for (const cambioBRLporUSD6 of cambios) {
          const alvo = valorBRL6 * 10n ** 12n;
          const porUnidade = precoCotaUSD6 * cambioBRLporUSD6;
          if (alvo / porUnidade >= 2n ** 64n - 1n) continue; // não cabe em u64: coberto em outro teste

          const minimo = converterBRLparaCotas({ valorBRL6, precoCotaUSD6, cambioBRLporUSD6 });
          expect(minimo * porUnidade >= alvo).toBe(true);
          expect((minimo - 1n) * porUnidade >= alvo).toBe(false);

          const estrito = converterBRLparaCotas({ valorBRL6, precoCotaUSD6, cambioBRLporUSD6, estrito: true });
          expect(estrito * porUnidade > alvo).toBe(true);
          expect((estrito - 1n) * porUnidade > alvo).toBe(false);
          casos++;
        }
      }
    }
    expect(casos).toBeGreaterThan(100);
  });

  it("preço ou câmbio ausente: erro com código próprio", () => {
    const base = { valorBRL6: 60_000n * REAIS, precoCotaUSD6: PRECO, cambioBRLporUSD6: CAMBIO };
    expect(codigoDe(() => converterBRLparaCotas({ ...base, precoCotaUSD6: null }))).toBe("PRECO_AUSENTE");
    expect(codigoDe(() => converterBRLparaCotas({ ...base, precoCotaUSD6: undefined }))).toBe("PRECO_AUSENTE");
    expect(codigoDe(() => converterBRLparaCotas({ ...base, cambioBRLporUSD6: null }))).toBe("CAMBIO_AUSENTE");
    expect(codigoDe(() => converterBRLparaCotas({ ...base, cambioBRLporUSD6: undefined }))).toBe("CAMBIO_AUSENTE");
  });

  it("preço, câmbio ou valor zero ou negativo: erro com código próprio", () => {
    const base = { valorBRL6: 60_000n * REAIS, precoCotaUSD6: PRECO, cambioBRLporUSD6: CAMBIO };
    expect(codigoDe(() => converterBRLparaCotas({ ...base, precoCotaUSD6: 0n }))).toBe("PRECO_INVALIDO");
    expect(codigoDe(() => converterBRLparaCotas({ ...base, precoCotaUSD6: -1n }))).toBe("PRECO_INVALIDO");
    expect(codigoDe(() => converterBRLparaCotas({ ...base, cambioBRLporUSD6: 0n }))).toBe("CAMBIO_INVALIDO");
    expect(codigoDe(() => converterBRLparaCotas({ ...base, cambioBRLporUSD6: -5n }))).toBe("CAMBIO_INVALIDO");
    expect(codigoDe(() => converterBRLparaCotas({ ...base, valorBRL6: 0n }))).toBe("VALOR_INVALIDO");
    expect(codigoDe(() => converterBRLparaCotas({ ...base, valorBRL6: -1n }))).toBe("VALOR_INVALIDO");
  });

  it("recusa o que não é bigint (nada de ponto flutuante)", () => {
    const base = { valorBRL6: 60_000n * REAIS, precoCotaUSD6: PRECO, cambioBRLporUSD6: CAMBIO };
    expect(codigoDe(() => converterBRLparaCotas({ ...base, valorBRL6: 60000 as unknown as bigint }))).toBe(
      "VALOR_INVALIDO",
    );
    expect(codigoDe(() => converterBRLparaCotas({ ...base, precoCotaUSD6: 10.2 as unknown as bigint }))).toBe(
      "PRECO_INVALIDO",
    );
    expect(codigoDe(() => converterBRLparaCotas({ ...base, cambioBRLporUSD6: "5" as unknown as bigint }))).toBe(
      "CAMBIO_INVALIDO",
    );
  });

  it("resultado que não cabe em u64: erro, no limite exato", () => {
    const max = 2n ** 64n - 1n;
    // com preço e câmbio 1, cada unidade vale 10^-12 de valorBRL6: minimo = valor * 10^12
    const um = { precoCotaUSD6: 10n ** 6n, cambioBRLporUSD6: 10n ** 6n }; // minimo = valorBRL6
    expect(converterBRLparaCotas({ valorBRL6: max, ...um })).toBe(max);
    expect(codigoDe(() => converterBRLparaCotas({ valorBRL6: max + 1n, ...um }))).toBe("FORA_DE_U64");
    // no modo estrito o limite chega uma unidade antes
    expect(converterBRLparaCotas({ valorBRL6: max - 1n, ...um, estrito: true })).toBe(max);
    expect(codigoDe(() => converterBRLparaCotas({ valorBRL6: max, ...um, estrito: true }))).toBe("FORA_DE_U64");
  });
});

describe("valorEmBRL6", () => {
  it("1 cota a US$ 10,20 e R$ 5,00 vale R$ 51,00", () => {
    expect(valorEmBRL6(1_000_000n, PRECO, CAMBIO)).toBe(51n * REAIS);
  });

  it("150 cotas valem R$ 7.650,00 e zero cotas valem zero", () => {
    expect(valorEmBRL6(150_000_000n, PRECO, CAMBIO)).toBe(7_650n * REAIS);
    expect(valorEmBRL6(0n, PRECO, CAMBIO)).toBe(0n);
  });

  it("arredonda para baixo", () => {
    // 1 unidade vale R$ 0,000051: abaixo de 1 em valorBRL6
    expect(valorEmBRL6(1n, PRECO, CAMBIO)).toBe(51n);
    expect(valorEmBRL6(1n, 1n, 1n)).toBe(0n);
    expect(valorEmBRL6(3n, 333_333n, 1_000_000n)).toBe(0n); // 0,999999 arredonda para 0
  });

  it("o mínimo convertido de volta nunca vale menos que o pedido", () => {
    for (const valor of [60_000n * REAIS, 1_000_000n * REAIS, 123_456_789n]) {
      const minimo = converterBRLparaCotas({ valorBRL6: valor, precoCotaUSD6: PRECO, cambioBRLporUSD6: CAMBIO });
      expect(valorEmBRL6(minimo, PRECO, CAMBIO) >= valor).toBe(true);
    }
  });

  it("recusa quantidade negativa e preço ou câmbio ausente", () => {
    expect(codigoDe(() => valorEmBRL6(-1n, PRECO, CAMBIO))).toBe("QUANTIDADE_INVALIDA");
    expect(codigoDe(() => valorEmBRL6(1n, null, CAMBIO))).toBe("PRECO_AUSENTE");
    expect(codigoDe(() => valorEmBRL6(1n, PRECO, 0n))).toBe("CAMBIO_INVALIDO");
  });
});
