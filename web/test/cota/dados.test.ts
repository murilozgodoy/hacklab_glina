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
    expect(carga.dados.origem).toEqual({ tipo: "COPIA", geradoEm: "2026-12-01T12:00:00Z" });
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

describe("simulação de falhas, também na demo publicada", () => {
  it("só aceita as duas simulações conhecidas", async () => {
    const { lerSimulacao } = await import("../../app/[locale]/cota/dados");
    expect(lerSimulacao("fonte-fora")).toBe("fonte-fora");
    expect(lerSimulacao("rede-errada")).toBe("rede-errada");
    for (const v of ["", "outra", "FONTE-FORA", undefined, ["fonte-fora"]]) expect(lerSimulacao(v)).toBeNull();
  });
  it("fonte fora e rede errada viram os erros certos; sem simulação, carrega normal", async () => {
    const { fonteSimulada } = await import("../../app/[locale]/cota/dados");
    expect(await carregarDados(fonteSimulada("fonte-fora", fonteDeDesenvolvimento), SEPOLIA)).toEqual({ ok: false, erro: "FONTE_INDISPONIVEL" });
    expect(await carregarDados(fonteSimulada("rede-errada", fonteDeDesenvolvimento), SEPOLIA)).toEqual({ ok: false, erro: "REDE_ERRADA" });
    expect((await carregarDados(fonteSimulada(null, fonteDeDesenvolvimento), SEPOLIA)).ok).toBe(true);
  });
});

// Revisão de 01/12: o cache fictício traz o explorador de verdade, e a /cota abria o Etherscan com
// endereços e transações inventados. Com a fonte de desenvolvimento, nenhum link é montado.
describe("dados de desenvolvimento não levam ao explorador", () => {
  const CARTEIRAS = [
    "0xe4973a901a68aa4b2332f4a66b9d16e043291743",
    "0x5013cc4fd88f9e3d2a8a2fb05aa2b55dbc88a52d",
    "0xe9b1df7b47484276cb6a59fc061603aa5754ef19",
    "0xd0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0",
  ];

  it("a fonte de desenvolvimento chega à tela sem explorador, também com a simulação", async () => {
    const { fonteSimulada } = await import("../../app/[locale]/cota/dados");
    for (const f of [fonteDeDesenvolvimento, fonteSimulada(null, fonteDeDesenvolvimento)]) {
      const carga = await carregarDados(f, SEPOLIA);
      if (!carga.ok) throw new Error(carga.erro);
      expect(carga.dados.cache.rede.explorador).toBe("");
    }
    // O arquivo continua como está: só a tela deixa de montar os links.
    expect(cacheDev.rede.explorador).toMatch(/^https:\/\//);
  });

  it("nenhum atalho NoRegistro nem \"Ver registro original\" da /cota aponta para o explorador", async () => {
    const { consultarCarteira } = await import("../../app/[locale]/cota/extrato");
    const carga = await carregarDados(fonteDeDesenvolvimento, SEPOLIA);
    if (!carga.ok) throw new Error(carga.erro);
    for (const carteira of CARTEIRAS) {
      const r = consultarCarteira(carga.dados, carteira, "2026-12-01");
      if (r.tipo !== "EXTRATO") throw new Error(`esperava extrato, veio ${r.tipo}`);
      const e = r.extrato;
      expect(Object.values(e.links).every((l) => l === null), carteira).toBe(true);
      expect(e.frases.every((f) => f.linkProva === ""), carteira).toBe(true);
      expect(e.anomalias.every((a) => a.linkProva === null), carteira).toBe(true);
      expect((e.historicoValor ?? []).flatMap((h) => h.registros).every((reg) => reg.linkProva === ""), carteira).toBe(true);
      expect(JSON.stringify(e), carteira).not.toMatch(/https?:\/\//);
    }
  });

  it("uma fonte com dados da rede continua com o explorador", async () => {
    const carga = await carregarDados(fonte(async () => structuredClone(cacheDev)), SEPOLIA);
    if (!carga.ok) throw new Error(carga.erro);
    expect(carga.dados.cache.rede.explorador).toBe("https://sepolia.etherscan.io");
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

describe("produção nunca mostra dados fictícios", () => {
  it("o cache de desenvolvimento só vale em desenvolvimento ou com NEXT_PUBLIC_DADOS_DEV=1", async () => {
    const { escolherFonte, fonteDeDesenvolvimento, fonteDeProducao } = await import("../../app/[locale]/cota/dados");
    expect(escolherFonte({ NODE_ENV: "development" })).toBe(fonteDeDesenvolvimento);
    expect(escolherFonte({ NODE_ENV: "production", NEXT_PUBLIC_DADOS_DEV: "1" })).toBe(fonteDeDesenvolvimento);
    expect(escolherFonte({ NODE_ENV: "production" })).toBe(fonteDeProducao);
    expect(escolherFonte({ NODE_ENV: "production", NEXT_PUBLIC_DADOS_DEV: "0" })).toBe(fonteDeProducao);
    expect(escolherFonte({ NODE_ENV: "test" })).toBe(fonteDeProducao);
  });

  it("sem o cache do indexador, a produção responde SEM_DADOS, sem extrato nem exemplos fictícios", async () => {
    const { fonteDeProducao } = await import("../../app/[locale]/cota/dados");
    // web/public/exemplos.json nasce como marcador sem exemplos, até o setup gravar o de verdade
    for (const e of fonteDeProducao.exemplos) expect(e.carteira).not.toMatch(/^0x(c0|d0|e0)/);
    const marcador = { semDados: true, aviso: "o indexador ainda não rodou" };
    expect(await carregarDados(fonte(async () => marcador), SEPOLIA)).toEqual({ ok: false, erro: "SEM_DADOS" });
  });

  it("o arquivo do site começa como marcador de 'sem dados', até o indexador gravar o cache real", async () => {
    const { fonteDeProducao } = await import("../../app/[locale]/cota/dados");
    const carga = await carregarDados(fonteDeProducao, SEPOLIA);
    // Ou o marcador (antes do indexador), ou um cache real da Sepolia; nunca o de desenvolvimento.
    if (carga.ok) expect(carga.dados.cache.contratos.cotaToken).not.toBe("0xc0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0");
    else expect(carga.erro).toBe("SEM_DADOS");
  });

  it("o cache de desenvolvimento se declara fictício e nunca é o do site", () => {
    expect(cacheDev.aviso).toMatch(/FICTÍCIOS/);
  });
});

describe("explorador vazio só na rede local (Anvil, 31337)", () => {
  const ANVIL = 31337;
  const semExplorador = (chainId: number) => ({ ...structuredClone(cacheDev), rede: { ...cacheDev.rede, chainId, explorador: "" } });

  it("vazio + 31337: extrato normal", async () => {
    const carga = await carregarDados(fonte(async () => semExplorador(ANVIL)), ANVIL);
    expect(carga.ok).toBe(true);
  });

  it("vazio + Sepolia: dados inválidos, como antes", async () => {
    expect(await carregarDados(fonte(async () => semExplorador(SEPOLIA)), SEPOLIA)).toEqual({ ok: false, erro: "DADOS_INVALIDOS" });
  });

  it("http:// é recusado em qualquer rede", async () => {
    for (const chainId of [ANVIL, SEPOLIA]) {
      const http = { ...structuredClone(cacheDev), rede: { ...cacheDev.rede, chainId, explorador: "http://localhost:4000" } };
      expect(await carregarDados(fonte(async () => http), chainId)).toEqual({ ok: false, erro: "DADOS_INVALIDOS" });
    }
  });
});
