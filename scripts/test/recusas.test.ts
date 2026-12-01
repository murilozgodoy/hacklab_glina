// Motivo das recusas (scripts/setup/recusas.ts): o setup nunca adivinha por que uma transação
// foi recusada. Funções puras, sem rede.
import { describe, expect, it } from "vitest";
import type { Hex } from "viem";
import { conferirMotivoDaTentativa, motivoDaRecusa, nomeDoErro, SEM_GAS, SEM_MOTIVO } from "../setup/recusas";

const BLOQUEADA = `0x${"b1".repeat(20)}` as const;
const OUTRA = `0x${"c2".repeat(20)}` as const;
const carteiraBloqueada = (c: string) => `0xb68e07ad${"0".repeat(24)}${c.slice(2)}` as Hex;
const impressaoJaUsada = `0x6ae7a797${"12".repeat(32)}` as Hex;

describe("motivo de uma recusa", () => {
  it("o nome do erro sai do seletor, dos três contratos", () => {
    expect(nomeDoErro(impressaoJaUsada)).toBe("ImpressaoJaUsada");
    expect(nomeDoErro(carteiraBloqueada(BLOQUEADA))).toBe("CarteiraBloqueada");
    expect(nomeDoErro("0xd20b5d48")).toBe("CorrecaoSemMudanca");
    expect(nomeDoErro("0x12345678")).toBe("erro 0x12345678");
    expect(nomeDoErro(null)).toBe(SEM_MOTIVO);
    expect(nomeDoErro("0x")).toBe(SEM_MOTIVO);
  });

  it("gás usado igual ao limite é falta de gás, mesmo que a repetição da chamada traga outro motivo", () => {
    expect(motivoDaRecusa({ gasUsado: 150_000n, limite: 150_000n, dados: null })).toBe(SEM_GAS);
    expect(motivoDaRecusa({ gasUsado: 150_000n, limite: 150_000n, dados: impressaoJaUsada })).toBe(SEM_GAS);
    expect(motivoDaRecusa({ gasUsado: 40_000n, limite: 150_000n, dados: impressaoJaUsada })).toBe("ImpressaoJaUsada");
    // sem seletor, nunca vira ImpressaoJaUsada
    expect(motivoDaRecusa({ gasUsado: 40_000n, limite: 150_000n, dados: null })).toBe(SEM_MOTIVO);
    expect(motivoDaRecusa({ gasUsado: 40_000n, limite: null, dados: null })).toBe(SEM_MOTIVO);
  });
});

describe("tentativa recusada: só vale CarteiraBloqueada com a carteira certa", () => {
  it("aceita CarteiraBloqueada(carteira bloqueada do plano)", () => {
    expect(() => conferirMotivoDaTentativa("t1", carteiraBloqueada(BLOQUEADA), BLOQUEADA, "simulação")).not.toThrow();
  });

  it("recusa outro motivo, outra carteira, dados a mais, e simulação que passou ou ficou sem gás", () => {
    expect(() => conferirMotivoDaTentativa("t1", impressaoJaUsada, BLOQUEADA, "simulação")).toThrow(/outro motivo \(ImpressaoJaUsada/);
    expect(() => conferirMotivoDaTentativa("t1", `0xe450d38c${"00".repeat(96)}`, BLOQUEADA, "transação")).toThrow(/ERC20InsufficientBalance/);
    expect(() => conferirMotivoDaTentativa("t1", carteiraBloqueada(OUTRA), BLOQUEADA, "simulação")).toThrow(/outro motivo/);
    expect(() => conferirMotivoDaTentativa("t1", `${carteiraBloqueada(BLOQUEADA)}00` as Hex, BLOQUEADA, "simulação")).toThrow(/outro motivo/);
    expect(() => conferirMotivoDaTentativa("t1", null, BLOQUEADA, "transação")).toThrow(/não foi recusada pelo contrato/);
  });
});
