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
    expect(r).toEqual({ tipo: "IGUAL", fontes: 2, de: 2, bloco: 9530003 });
    expect(a.pedidos).toEqual([9530003n]);
    expect(b.pedidos).toEqual([9530003n]);
  });

  it("principal fora do ar: a reserva confere sozinha", async () => {
    const r = await conferirAoVivo({ ...base, principal: rede({ falha: "tudo" }).leitor, reserva: rede().leitor });
    expect(r).toMatchObject({ tipo: "IGUAL", fontes: 1, de: 2 });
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
    expect(r).toEqual({
      tipo: "FONTES_DISCORDAM",
      bloco: 9530000,
      saldos: ["1500000000", "1400000000"],
      bloqueios: [false, false],
    });
  });

  it("saldo mudou: MUDOU com o saldo lido agora e as movimentações depois da cópia", async () => {
    const pedidos: { deBloco: number; ateBloco: number; fonte: number }[] = [];
    const r = await conferirAoVivo({
      ...base,
      principal: rede({ saldo: 1600000000n }).leitor,
      lerNovidades: async (q) => {
        pedidos.push(q);
        return ["nova"];
      },
    });
    expect(r).toEqual({
      tipo: "MUDOU",
      fontes: 1,
      de: 1,
      bloco: 9530000,
      saldo: "1600000000",
      bloqueada: false,
      novidades: { ok: true, valor: ["nova"] },
    });
    // até o MESMO bloco do saldo, na fonte que respondeu
    expect(pedidos).toEqual([{ deBloco: 9521601, ateBloco: 9530000, fonte: 0 }]);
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

  it("cópia sem saldo lido: resposta própria, sem dizer que mudou", async () => {
    const r = await conferirAoVivo({ ...base, copia: { ...COPIA, saldo: null }, principal: rede().leitor });
    expect(r).toEqual({ tipo: "COPIA_SEM_SALDO", fontes: 1, de: 1, bloco: 9530000, saldo: "1500000000", bloqueada: false });
  });
});

describe("revisão de 01/12", () => {
  it("as movimentações novas são lidas na fonte que respondeu, não no principal descartado", async () => {
    const fontes: number[] = [];
    const r = await conferirAoVivo({
      ...base,
      principal: rede({ chainId: 1 }).leitor,
      reserva: rede({ saldo: 1550000000n }).leitor,
      lerNovidades: async (q) => {
        fontes.push(q.fonte);
        return [];
      },
    });
    expect(r).toMatchObject({ tipo: "MUDOU", fontes: 1, de: 2 });
    expect(fontes).toEqual([1]);
  });

  it("principal fora do ar: as novidades também vêm da reserva", async () => {
    const fontes: number[] = [];
    await conferirAoVivo({
      ...base,
      principal: rede({ falha: "tudo" }).leitor,
      reserva: rede({ saldo: 1550000000n }).leitor,
      lerNovidades: async (q) => {
        fontes.push(q.fonte);
        return [];
      },
    });
    expect(fontes).toEqual([1]);
  });

  it("fonte atrasada (ponta antes do fim da cópia) é descartada: nunca mostra saldo de antes da cópia", async () => {
    expect(await conferirAoVivo({ ...base, principal: rede({ bloco: 9521000n, saldo: 1400000000n }).leitor })).toEqual({
      tipo: "INDISPONIVEL",
    });
    const r = await conferirAoVivo({
      ...base,
      principal: rede({ bloco: 9521000n, saldo: 1400000000n }).leitor,
      reserva: rede({ bloco: 9530000n }).leitor,
    });
    expect(r).toEqual({ tipo: "IGUAL", fontes: 1, de: 2, bloco: 9530000 });
  });

  it("fontes que discordam só no bloqueio dizem isso", async () => {
    const r = await conferirAoVivo({ ...base, principal: rede().leitor, reserva: rede({ bloqueada: true }).leitor });
    expect(r).toMatchObject({ tipo: "FONTES_DISCORDAM", saldos: ["1500000000", "1500000000"], bloqueios: [false, true] });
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
      { id: `${tx(901)}:0`, tipo: "TRANSFERENCIA" as const, bloco: cacheDev.blocoFinal + 100, logIndex: 0, timestamp: 1796000000, txHash: tx(901), de: outra, para: CARTEIRA as `0x${string}`, quantidade: "50000000" },
      { id: `${tx(902)}:0`, tipo: "TRANSFERENCIA" as const, bloco: cacheDev.blocoFinal + 200, logIndex: 0, timestamp: 1796000100, txHash: tx(902), de: CARTEIRA as `0x${string}`, para: outra, quantidade: "10000000" },
    ];
    const frases = frasesDepoisDaCopia({
      daCopia: daCarteira,
      novos,
      blocoFinalDaCopia: cacheDev.blocoFinal,
      blocoSeguro: cacheDev.blocoFinal + 150,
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

describe("frases depois da cópia sem explorador", () => {
  it("ficam sem link", async () => {
    const { frasesDepoisDaCopia } = await import("../../app/[locale]/cota/aoVivo");
    const tx = `0x${"9".repeat(64)}` as `0x${string}`;
    const frases = frasesDepoisDaCopia({
      daCopia: [],
      novos: [{ id: `${tx}:0`, tipo: "TRANSFERENCIA", bloco: 10, logIndex: 0, timestamp: 1796000000, txHash: tx, de: null, para: CARTEIRA as `0x${string}`, quantidade: "1000000" }],
      blocoFinalDaCopia: 5,
      blocoSeguro: 10,
      carteira: CARTEIRA,
      explorador: "",
      decimals: 6,
    });
    expect(frases.map((f) => f.linkProva)).toEqual([""]);
  });
});
