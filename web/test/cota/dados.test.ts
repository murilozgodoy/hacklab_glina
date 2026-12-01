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
    expect(carga.exemplos.map((e) => e.chave)).toEqual(["aportes", "bloqueio", "atencao", "zerada", "sem-movimentacao"]);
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
    for (const lixo of [
      null,
      {},
      { ...cacheDev, eventos: "nada" },
      { ...cacheDev, rede: null },
      { ...cacheDev, rede: { ...cacheDev.rede, explorador: "javascript:alert(1)//" } },
      { ...cacheDev, rede: { ...cacheDev.rede, explorador: "http://sepolia.etherscan.io" } },
      { ...cacheDev, contratos: undefined },
      { ...cacheDev, contratos: { ...cacheDev.contratos, cotaToken: "x" } },
      { ...cacheDev, decimals: 1.5 },
      { ...cacheDev, decimals: -1 },
    ]) {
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

describe("carteiras de exemplo do script de setup (exemplos.json)", () => {
  it("lê os rótulos combinados, na ordem da tela, e ignora os desconhecidos", async () => {
    const { exemplosDoSetup } = await import("../../app/[locale]/cota/dados");
    const a = (n: number) => `0x${String(n).repeat(40)}`;
    const arquivo = {
      aviso: "FICTÍCIO",
      snapshotId: 1,
      exemplos: [
        { rotulo: "acima-de-1-milhao", carteira: a(1), segredo: "0x1", saldo: "25000000000" },
        { rotulo: "sem-movimentacao", carteira: a(2), segredo: null, saldo: "0" },
        { rotulo: "passa-60-mil", carteira: a(3), segredo: "0x3", saldo: "1" }, // é do /provar
        { rotulo: "aportes", carteira: a(4).toUpperCase().replace("0X", "0x"), segredo: "0x4", saldo: "1" },
        { rotulo: "bloqueio", carteira: "não é endereço", segredo: null, saldo: "0" },
      ],
    };
    expect(exemplosDoSetup(arquivo)).toEqual([
      { chave: "aportes", carteira: a(4) },
      { chave: "sem-movimentacao", carteira: a(2) },
      { chave: "acima-de-1-milhao", carteira: a(1) },
    ]);
  });

  it("arquivo fora do formato vira lista vazia, sem derrubar a tela", async () => {
    const { exemplosDoSetup } = await import("../../app/[locale]/cota/dados");
    for (const lixo of [null, {}, { exemplos: "x" }, { exemplos: [null, 3] }]) expect(exemplosDoSetup(lixo)).toEqual([]);
  });

  it("a mesma carteira com dois rótulos aparece uma vez só", async () => {
    const { exemplosDoSetup } = await import("../../app/[locale]/cota/dados");
    const c = `0x${"a".repeat(40)}`;
    const lista = exemplosDoSetup({
      exemplos: [
        { rotulo: "atencao", carteira: c },
        { rotulo: "acima-de-1-milhao", carteira: c },
      ],
    });
    expect(lista).toEqual([{ chave: "atencao", carteira: c }]);
  });
});
