// conferirCacheNaRede: antes de publicar uma foto (que não se corrige), o snapshot relê da rede,
// no bloco do cache, tudo o que decide a foto, e compara com o cache. Aqui com um leitor de mentira;
// com os contratos de verdade, o teste fica em eventos.anvil.test.ts.
import { describe, expect, it } from "vitest";
import { montarCache } from "../src/cache";
import { conferirCacheNaRede } from "../src/conferir-cache";
import { ErroDeLeitura } from "../src/eventos";
import { campoParaHex } from "../src/foto";
import type { LeitorDeSaldo } from "../src/indexar";
import type { Cache, Endereco } from "../src/tipos";
import { ANA, EXPLORADOR, JOAO, MARIA, REF, cotas, emissao } from "./apoio/fabrica";

const TOKEN = `0x${"70".repeat(20)}` as Endereco;
const CADEADOS = `0x${"71".repeat(20)}` as Endereco;
const SEM_CADEADO = `0x${"00".repeat(32)}`;
const IMP_MARIA = campoParaHex(123n);
const IMP_JOAO = campoParaHex(456n);

const cache: Cache = montarCache({
  rede: { chainId: 11155111, nome: "Sepolia", explorador: EXPLORADOR },
  contratos: { cotaToken: TOKEN, cadeados: CADEADOS, valorCota: `0x${"72".repeat(20)}` },
  blocoInicial: 5,
  blocoFinal: 20,
  geradoEm: "2026-12-02T18:00:00Z",
  eventos: [
    ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100), ref: REF }),
    ...emissao({ tx: 2, bloco: 11, logIndex: 0, para: JOAO, quantidade: cotas(50), ref: REF }),
  ],
  saldosOnChain: { [MARIA]: 100_000_000n, [JOAO]: 50_000_000n },
  impressoes: { [MARIA]: IMP_MARIA, [JOAO]: IMP_JOAO },
});

type Estado = { oferta: bigint; saldos: Record<string, bigint>; cadeados: Record<string, string>; bloqueadas: string[]; falha?: string };
const REDE_IGUAL: Estado = {
  oferta: 150_000_000n,
  saldos: { [MARIA]: 100_000_000n, [JOAO]: 50_000_000n },
  cadeados: { [MARIA]: IMP_MARIA, [JOAO]: IMP_JOAO },
  bloqueadas: [],
};

function leitor(estado: Estado): { leitor: LeitorDeSaldo; blocos: Set<bigint | undefined> } {
  const blocos = new Set<bigint | undefined>();
  return {
    blocos,
    leitor: {
      readContract: async ({ address, functionName, args, blockNumber }) => {
        blocos.add(blockNumber);
        if (functionName === estado.falha) throw new Error("fetch failed");
        const carteira = String(args?.[0]);
        if (address === CADEADOS) return estado.cadeados[carteira] ?? SEM_CADEADO;
        if (functionName === "totalSupply") return estado.oferta;
        if (functionName === "bloqueada") return estado.bloqueadas.includes(carteira);
        return estado.saldos[carteira] ?? 0n;
      },
    },
  };
}

describe("conferirCacheNaRede", () => {
  it("cache igual à rede: nenhuma diferença, e tudo é lido no bloco do cache", async () => {
    const { leitor: l, blocos } = leitor(REDE_IGUAL);
    expect(await conferirCacheNaRede(l, cache)).toEqual([]);
    expect([...blocos]).toEqual([20n]);
  });

  it("carteira com cotas que não está no cache: o total de cotas do contrato denuncia", async () => {
    // A Ana tem 30 cotas na rede e nenhum evento no cache (bloco inicial errado, RPC que devolveu lista incompleta).
    const d = await conferirCacheNaRede(leitor({ ...REDE_IGUAL, oferta: 180_000_000n, saldos: { ...REDE_IGUAL.saldos, [ANA]: 30_000_000n } }).leitor, cache);
    expect(d).toEqual([{ carteira: null, campo: "totalDeCotas", noCache: "150000000", naRede: "180000000" }]);
  });

  it("saldo, cadeado ou bloqueio diferente do cache: diz a carteira e o campo", async () => {
    const outra = campoParaHex(789n);
    const d = await conferirCacheNaRede(
      leitor({
        oferta: 150_000_000n,
        saldos: { [MARIA]: 90_000_000n, [JOAO]: 60_000_000n },
        cadeados: { [MARIA]: outra.toUpperCase().replace("0X", "0x") },
        bloqueadas: [JOAO],
      }).leitor,
      cache,
    );
    expect(d).toEqual([
      { carteira: MARIA, campo: "saldo", noCache: "100000000", naRede: "90000000" },
      { carteira: MARIA, campo: "cadeado", noCache: IMP_MARIA, naRede: outra },
      { carteira: JOAO, campo: "saldo", noCache: "50000000", naRede: "60000000" },
      { carteira: JOAO, campo: "cadeado", noCache: IMP_JOAO, naRede: "sem cadeado" },
      { carteira: JOAO, campo: "bloqueio", noCache: "desbloqueada", naRede: "bloqueada" },
    ]);
  });

  it("consulta que falha não vira 'está igual': lança ErroDeLeitura", async () => {
    for (const falha of ["totalSupply", "balanceOf", "impressaoDe", "bloqueada"]) {
      await expect(conferirCacheNaRede(leitor({ ...REDE_IGUAL, falha }).leitor, cache), falha).rejects.toBeInstanceOf(ErroDeLeitura);
    }
  });
});
