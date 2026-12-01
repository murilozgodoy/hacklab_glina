// Conferência ao vivo (ADR 0026, seção 4.8): a cópia é conferida na rede, em até dois RPCs.
import { describe, expect, it } from "vitest";
import { conferirAoVivo, type LeitorDaRede } from "../../app/[locale]/cota/aoVivo";

const CARTEIRA = "0xe4973a901a68aa4b2332f4a66b9d16e043291743";
const SEPOLIA = 11155111;
const COPIA = { saldo: "1500000000", bloqueada: false, blocoFinal: 9521600 };

function rede(o: { chainId?: number; bloco?: bigint; saldo?: bigint; bloqueada?: boolean; falha?: "tudo" | "leitura" } = {}) {
  const pedidos: bigint[] = [];
  const leitor: LeitorDaRede = {
    chainId: async () => {
      if (o.falha === "tudo") throw new Error("fora do ar");
      return o.chainId ?? SEPOLIA;
    },
    blocoAtual: async () => o.bloco ?? 9530000n,
    lerCarteira: async (_c, bloco) => {
      pedidos.push(bloco);
      if (o.falha === "leitura") throw new Error("limite de chamadas");
      return { saldo: o.saldo ?? 1500000000n, bloqueada: o.bloqueada ?? false };
    },
  };
  return { leitor, pedidos };
}

const base = { chainIdEsperado: SEPOLIA, carteira: CARTEIRA, copia: COPIA } as const;

describe("conferência ao vivo", () => {
  it("nada mudou: IGUAL, com as duas fontes, lidas no mesmo bloco", async () => {
    const a = rede({ bloco: 9530005n });
    const b = rede({ bloco: 9530003n });
    const r = await conferirAoVivo({ ...base, principal: a.leitor, reserva: b.leitor });
    expect(r).toEqual({ tipo: "IGUAL", fontes: 2, bloco: 9530003 });
    expect(a.pedidos).toEqual([9530003n]);
    expect(b.pedidos).toEqual([9530003n]);
  });

  it("principal fora do ar: a reserva confere sozinha", async () => {
    const r = await conferirAoVivo({ ...base, principal: rede({ falha: "tudo" }).leitor, reserva: rede().leitor });
    expect(r).toMatchObject({ tipo: "IGUAL", fontes: 1 });
  });

  it("as duas fontes fora: INDISPONIVEL, nunca saldo zero", async () => {
    const r = await conferirAoVivo({ ...base, principal: rede({ falha: "tudo" }).leitor, reserva: rede({ falha: "leitura" }).leitor });
    expect(r).toEqual({ tipo: "INDISPONIVEL" });
  });

  it("RPC em outra rede é descartado; se só sobrar ele, REDE_ERRADA", async () => {
    expect(await conferirAoVivo({ ...base, principal: rede({ chainId: 1 }).leitor })).toEqual({ tipo: "REDE_ERRADA" });
    const r = await conferirAoVivo({ ...base, principal: rede({ chainId: 1 }).leitor, reserva: rede().leitor });
    expect(r).toMatchObject({ tipo: "IGUAL", fontes: 1 });
  });

  it("fontes que discordam não escolhem um lado", async () => {
    const r = await conferirAoVivo({ ...base, principal: rede().leitor, reserva: rede({ saldo: 1400000000n }).leitor });
    expect(r).toEqual({ tipo: "FONTES_DISCORDAM", bloco: 9530000, saldos: ["1500000000", "1400000000"] });
  });

  it("saldo mudou: MUDOU com o saldo lido agora e as movimentações depois da cópia", async () => {
    const pedidos: number[] = [];
    const r = await conferirAoVivo({
      ...base,
      principal: rede({ saldo: 1600000000n }).leitor,
      lerNovidades: async (deBloco) => {
        pedidos.push(deBloco);
        return ["nova"];
      },
    });
    expect(r).toEqual({
      tipo: "MUDOU",
      fontes: 1,
      bloco: 9530000,
      saldo: "1600000000",
      bloqueada: false,
      novidades: { ok: true, valor: ["nova"] },
    });
    expect(pedidos).toEqual([9521601]);
  });

  it("bloqueio mudou também conta como mudança", async () => {
    const r = await conferirAoVivo({ ...base, principal: rede({ bloqueada: true }).leitor });
    expect(r).toMatchObject({ tipo: "MUDOU", bloqueada: true, novidades: { ok: false } });
  });

  it("mudou, mas a leitura das movimentações falhou: mantém o saldo lido e avisa", async () => {
    const r = await conferirAoVivo({
      ...base,
      principal: rede({ saldo: 1600000000n }).leitor,
      lerNovidades: async () => {
        throw new Error("4444 pruned history unavailable");
      },
    });
    expect(r).toMatchObject({ tipo: "MUDOU", saldo: "1600000000", novidades: { ok: false } });
  });

  it("cópia sem saldo lido: o saldo de agora é novidade, não igualdade", async () => {
    const r = await conferirAoVivo({ ...base, copia: { ...COPIA, saldo: null }, principal: rede().leitor });
    expect(r).toMatchObject({ tipo: "MUDOU", saldo: "1500000000" });
  });
});

describe("frases depois da cópia", () => {
  it("só as movimentações novas, com o saldo continuando o da cópia e o aguardando acima do bloco seguro", async () => {
    const { eventosDaCarteira, frasesDepoisDaCopia } = await import("../../app/[locale]/cota/aoVivo");
    const cacheDev = (await import("../../public/dev/cache.json")).default as unknown as import("@hacklab/nucleo").Cache;
    const daCarteira = eventosDaCarteira(cacheDev.eventos, CARTEIRA);
    expect(daCarteira.every((e) => e.de === CARTEIRA || e.para === CARTEIRA)).toBe(true);
    const outra = "0x5013cc4fd88f9e3d2a8a2fb05aa2b55dbc88a52d" as const;
    const tx = (n: number) => `0x${n.toString(16).padStart(64, "0")}` as `0x${string}`;
    const novos = [
      { id: `${tx(901)}:0`, tipo: "TRANSFERENCIA" as const, bloco: 9521700, logIndex: 0, timestamp: 1796000000, txHash: tx(901), de: outra, para: CARTEIRA as `0x${string}`, quantidade: "50000000" },
      { id: `${tx(902)}:0`, tipo: "TRANSFERENCIA" as const, bloco: 9521800, logIndex: 0, timestamp: 1796000100, txHash: tx(902), de: CARTEIRA as `0x${string}`, para: outra, quantidade: "10000000" },
    ];
    const frases = frasesDepoisDaCopia({
      daCopia: daCarteira,
      novos,
      blocoFinalDaCopia: cacheDev.blocoFinal,
      blocoSeguro: 9521750,
      carteira: CARTEIRA,
      explorador: cacheDev.rede.explorador,
      decimals: 6,
    });
    expect(frases.map((f) => [f.chave, f.params["saldoDepois"], f.confirmada])).toEqual([
      ["evento.transferencia.recebida", "1550", true],
      ["evento.transferencia.enviada", "1540", false],
    ]);
  });
});
