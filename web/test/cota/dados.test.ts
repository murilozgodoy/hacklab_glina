import { describe, expect, it } from "vitest";
import cacheDev from "../../public/dev/cache.json";
import { carregarDados, fonteDeDesenvolvimento, type FonteDaCota } from "../../app/[locale]/cota/dados";

const SEPOLIA = 11155111;

function fonte(lerCache: () => Promise<unknown>): FonteDaCota {
  return { lerCache, exemplos: [] };
}

describe("fonte de dados da tela /cota", () => {
  it("cache de desenvolvimento: cópia com a data de geração e todos os eventos confirmados", async () => {
    const carga = await carregarDados(fonteDeDesenvolvimento, SEPOLIA);
    if (!carga.ok) throw new Error(carga.erro);
    expect(carga.dados.origem).toEqual({ tipo: "COPIA", geradoEm: "2026-11-30T12:00:00Z" });
    expect(carga.dados.blocoSeguro).toBe(cacheDev.blocoFinal);
    expect(carga.dados.papeis).toBeNull();
    expect(carga.exemplos.map((e) => e.chave)).toEqual(["aportes", "bloqueio", "atencao", "zerada", "nova"]);
  });

  it("todas as carteiras de exemplo têm endereço válido", async () => {
    for (const e of fonteDeDesenvolvimento.exemplos) expect(e.carteira).toMatch(/^0x[0-9a-f]{40}$/);
  });

  it("fonte fora do ar é um erro, nunca um extrato vazio", async () => {
    const carga = await carregarDados(fonte(() => Promise.reject(new Error("rede"))), SEPOLIA);
    expect(carga).toEqual({ ok: false, erro: "FONTE_INDISPONIVEL" });
  });

  it("dados de outra rede são recusados", async () => {
    const outra = { ...structuredClone(cacheDev), rede: { ...cacheDev.rede, chainId: 1 } };
    expect(await carregarDados(fonte(async () => outra), SEPOLIA)).toEqual({ ok: false, erro: "REDE_ERRADA" });
  });

  it("dados sem o formato do cache são recusados", async () => {
    for (const lixo of [null, {}, { ...cacheDev, eventos: "nada" }, { ...cacheDev, rede: null }]) {
      expect(await carregarDados(fonte(async () => lixo), SEPOLIA)).toEqual({ ok: false, erro: "DADOS_INVALIDOS" });
    }
  });

  it("papéis vêm do cache quando ele traz", async () => {
    const admin = "0x065e1f7157b68c2bc290967ca11d0684c26d4157";
    const comPapeis = { ...structuredClone(cacheDev), papeis: { ADMIN: [admin], EMISSOR: [admin], COMPLIANCE: [] } };
    const carga = await carregarDados(fonte(async () => comPapeis), SEPOLIA);
    if (!carga.ok) throw new Error(carga.erro);
    expect(carga.dados.papeis).toEqual({ ADMIN: [admin], EMISSOR: [admin], COMPLIANCE: [] });
  });
});

describe("simulação de falhas (só desenvolvimento)", () => {
  it("fonte fora e rede errada viram os erros certos; sem simulação, carrega normal", async () => {
    const { fonteSimulada } = await import("../../app/[locale]/cota/dados");
    expect(await carregarDados(fonteSimulada("fonte-fora"), SEPOLIA)).toEqual({ ok: false, erro: "FONTE_INDISPONIVEL" });
    expect(await carregarDados(fonteSimulada("rede-errada"), SEPOLIA)).toEqual({ ok: false, erro: "REDE_ERRADA" });
    expect((await carregarDados(fonteSimulada(null), SEPOLIA)).ok).toBe(true);
  });
});
