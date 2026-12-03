// AprovacaoGestora (ADR 0028): a foto do dia só inclui cadeados que a gestora aprovou e não revogou.
// Aqui: o cache guarda a aprovação, a foto deixa de fora o não aprovado, a conferência do cache acusa
// diferença com a rede, e falha de leitura nunca vira "não aprovado". Leitor de mentira.
import { describe, expect, it } from "vitest";
import { lerAprovacoes } from "../src/aprovacao-rede";
import { montarCache } from "../src/cache";
import { conferirCacheNaRede } from "../src/conferir-cache";
import { ErroDeLeitura } from "../src/eventos";
import { campoParaHex } from "../src/foto";
import type { LeitorDeSaldo } from "../src/indexar";
import { fotoDoCache } from "../src/snapshot";
import type { Cache, Endereco } from "../src/tipos";
import { EXPLORADOR, JOAO, MARIA, REF, cotas, emissao } from "./apoio/fabrica";

const TOKEN = `0x${"70".repeat(20)}` as Endereco;
const CADEADOS = `0x${"71".repeat(20)}` as Endereco;
const APROVACAO = `0x${"73".repeat(20)}` as Endereco;
const IMP_MARIA = campoParaHex(123n);
const IMP_JOAO = campoParaHex(456n);

const base = {
  rede: { chainId: 11155111, nome: "Sepolia", explorador: EXPLORADOR },
  contratos: { cotaToken: TOKEN, cadeados: CADEADOS, valorCota: `0x${"72".repeat(20)}` as Endereco, aprovacao: APROVACAO },
  blocoInicial: 5,
  blocoFinal: 20,
  geradoEm: "2026-12-03T10:00:00Z",
  eventos: [
    ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100), ref: REF }),
    ...emissao({ tx: 2, bloco: 11, logIndex: 0, para: JOAO, quantidade: cotas(50), ref: REF }),
  ],
  saldosOnChain: { [MARIA]: 100_000_000n, [JOAO]: 50_000_000n },
  impressoes: { [MARIA]: IMP_MARIA, [JOAO]: IMP_JOAO },
};

describe("cache com a AprovacaoGestora", () => {
  it("guarda a aprovação de cada carteira com cadeado; impressão sem resposta não vira aprovada", () => {
    const cache = montarCache({ ...base, aprovacoes: { [IMP_MARIA]: true } });
    expect(cache.carteiras[MARIA]!.aprovada).toBe(true);
    expect(cache.carteiras[JOAO]!.aprovada).toBe(false);
  });

  it("sem aprovações, o cache sai como antes, sem o campo", () => {
    const cache = montarCache(base);
    expect(cache.carteiras[MARIA]!.aprovada).toBeUndefined();
  });
});

describe("foto com a AprovacaoGestora", () => {
  it("cadeado não aprovado (ou revogado) fica fora da foto", async () => {
    const cache = montarCache({ ...base, aprovacoes: { [IMP_MARIA]: true, [IMP_JOAO]: false } });
    const { foto, fora } = await fotoDoCache(cache, { snapshotId: 1, dataISO: "2026-12-03" });
    expect(foto.folhas).toEqual([[IMP_MARIA, "100000000"]]);
    expect(fora).toContainEqual({ carteira: JOAO, motivo: "NAO_APROVADA" });
  });

  it("revogar o cadeado da Maria tira a linha dela da foto seguinte; a raiz muda", async () => {
    const antes = await fotoDoCache(montarCache({ ...base, aprovacoes: { [IMP_MARIA]: true, [IMP_JOAO]: true } }), {
      snapshotId: 1,
      dataISO: "2026-12-03",
    });
    const depois = await fotoDoCache(montarCache({ ...base, aprovacoes: { [IMP_MARIA]: false, [IMP_JOAO]: true } }), {
      snapshotId: 2,
      dataISO: "2026-12-04",
    });
    expect(antes.foto.folhas.map(([i]) => i)).toContain(IMP_MARIA);
    expect(depois.foto.folhas.map(([i]) => i)).not.toContain(IMP_MARIA);
    expect(depois.raiz).not.toBe(antes.raiz);
  });

  it("cache sem a AprovacaoGestora: a foto não filtra (comportamento de antes)", async () => {
    const { foto } = await fotoDoCache(montarCache(base), { snapshotId: 1, dataISO: "2026-12-03" });
    expect(foto.folhas).toHaveLength(2);
  });
});

function leitor(aprovadas: string[], falha = false): LeitorDeSaldo {
  return {
    readContract: async ({ address, functionName, args }) => {
      const arg = String(args?.[0]);
      if (address === APROVACAO) {
        if (falha) throw new Error("fetch failed");
        return aprovadas.includes(arg);
      }
      if (address === CADEADOS) return arg === MARIA ? IMP_MARIA : arg === JOAO ? IMP_JOAO : `0x${"00".repeat(32)}`;
      if (functionName === "totalSupply") return 150_000_000n;
      if (functionName === "bloqueada") return false;
      return arg === MARIA ? 100_000_000n : 50_000_000n;
    },
  };
}

describe("lerAprovacoes", () => {
  it("lê cada impressão uma vez, em minúsculas", async () => {
    const r = await lerAprovacoes(leitor([IMP_MARIA]), APROVACAO, [IMP_MARIA, IMP_MARIA.toUpperCase().replace("0X", "0x"), IMP_JOAO], 20n);
    expect(r).toEqual({ [IMP_MARIA]: true, [IMP_JOAO]: false });
  });

  it("falha de leitura lança erro: nunca vira 'não aprovado'", async () => {
    await expect(lerAprovacoes(leitor([], true), APROVACAO, [IMP_MARIA], 20n)).rejects.toBeInstanceOf(ErroDeLeitura);
  });
});

describe("conferirCacheNaRede com a AprovacaoGestora", () => {
  const cache: Cache = montarCache({ ...base, aprovacoes: { [IMP_MARIA]: true, [IMP_JOAO]: true } });

  it("rede igual ao cache: nenhuma diferença", async () => {
    expect(await conferirCacheNaRede(leitor([IMP_MARIA, IMP_JOAO]), cache)).toEqual([]);
  });

  it("cadeado revogado depois do cache: acusa a diferença antes de publicar", async () => {
    expect(await conferirCacheNaRede(leitor([IMP_MARIA]), cache)).toEqual([
      { carteira: JOAO, campo: "aprovacao", noCache: "aprovada", naRede: "não aprovada" },
    ]);
  });
});
