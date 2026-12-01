// Histórico do valor da cota (seção 6.2, campo opcional `historicoValor`): os eventos ValorPublicado e
// ValorCorrigido do ValorCota, em ordem, e a conferência dele com o valor atual de cada foto.
import { describe, expect, it } from "vitest";
import type { ClienteLeitura, LogLido } from "../src/eventos";
import { conferirHistoricoDeValor, lerHistoricoDeValor } from "../src/historico-valor";
import type { Cache, Endereco, EventoDeValor } from "../src/tipos";
import { T0, tx } from "./apoio/fabrica";

const VALOR_COTA = `0x${"5a".repeat(20)}` as Endereco;

function publicado(bloco: number, logIndex: number, snapshotId: bigint, dataISO: string, preco: bigint, cambio: bigint): LogLido {
  return {
    eventName: "ValorPublicado",
    args: { snapshotId, versao: 1, dataISO, precoCotaUSD6: preco, cambioBRLporUSD6: cambio },
    blockNumber: BigInt(bloco),
    logIndex,
    transactionHash: tx(bloco),
    blockTimestamp: BigInt(T0 + bloco * 12),
  };
}

function corrigido(bloco: number, logIndex: number, snapshotId: bigint, versao: number, preco: bigint, cambio: bigint, motivo: string): LogLido {
  return {
    eventName: "ValorCorrigido",
    args: { snapshotId, versao, novoPrecoCotaUSD6: preco, novoCambioBRLporUSD6: cambio, motivo },
    blockNumber: BigInt(bloco),
    logIndex,
    transactionHash: tx(bloco),
  };
}

// Foto 1 publicada no bloco 200; foto 2 publicada no 500 e corrigida no 600 (a correção vem sem hora no log).
const LOGS = [
  publicado(200, 1, 1n, "2026-12-01", 10_200_000n, 5_000_000n),
  publicado(500, 0, 2n, "2026-12-02", 10_250_000n, 5_050_000n),
  corrigido(600, 3, 2n, 2, 10_300_000n, 5_050_000n, "preço digitado errado"),
];

function cliente(opcoes: { limiteDeFaixa?: bigint } = {}) {
  const pedidos: { address: Endereco; fromBlock: bigint; toBlock: bigint }[] = [];
  const blocosPedidos: bigint[] = [];
  const c: ClienteLeitura = {
    getBlockNumber: async () => 1000n,
    getBlock: async (p) => {
      if ("blockTag" in p) return { number: 915n, timestamp: 0n };
      blocosPedidos.push(p.blockNumber);
      return { number: p.blockNumber, timestamp: BigInt(T0) + p.blockNumber * 12n };
    },
    getLogs: async ({ address, fromBlock, toBlock }) => {
      pedidos.push({ address, fromBlock, toBlock });
      if (opcoes.limiteDeFaixa !== undefined && toBlock - fromBlock + 1n > opcoes.limiteDeFaixa) {
        throw new Error("query exceeds max block range 100");
      }
      return LOGS.filter((l) => l.blockNumber! >= fromBlock && l.blockNumber! <= toBlock);
    },
  };
  return { c, pedidos, blocosPedidos };
}

const VALORES: Cache["valores"] = {
  "1": { versao: 1, dataISO: "2026-12-01", precoCotaUSD6: "10200000", cambioBRLporUSD6: "5000000", corrigido: false },
  "2": { versao: 2, dataISO: "2026-12-02", precoCotaUSD6: "10300000", cambioBRLporUSD6: "5050000", corrigido: true, motivo: "preço digitado errado" },
};

describe("lerHistoricoDeValor", () => {
  it("lê publicações e correções do ValorCota, em ordem, com a data da publicação na correção", async () => {
    const { c, pedidos, blocosPedidos } = cliente();
    const historico = await lerHistoricoDeValor(c, VALOR_COTA, 100n, 915n);
    expect(pedidos.every((p) => p.address === VALOR_COTA)).toBe(true);
    expect(historico).toEqual([
      { id: `${tx(200)}:1`, tipo: "PUBLICADO", snapshotId: 1, versao: 1, dataISO: "2026-12-01", precoCotaUSD6: "10200000", cambioBRLporUSD6: "5000000", motivo: null, bloco: 200, logIndex: 1, timestamp: T0 + 200 * 12, txHash: tx(200) },
      { id: `${tx(500)}:0`, tipo: "PUBLICADO", snapshotId: 2, versao: 1, dataISO: "2026-12-02", precoCotaUSD6: "10250000", cambioBRLporUSD6: "5050000", motivo: null, bloco: 500, logIndex: 0, timestamp: T0 + 500 * 12, txHash: tx(500) },
      { id: `${tx(600)}:3`, tipo: "CORRIGIDO", snapshotId: 2, versao: 2, dataISO: "2026-12-02", precoCotaUSD6: "10300000", cambioBRLporUSD6: "5050000", motivo: "preço digitado errado", bloco: 600, logIndex: 3, timestamp: T0 + 600 * 12, txHash: tx(600) },
    ] satisfies EventoDeValor[]);
    expect(blocosPedidos).toEqual([600n]); // só a correção veio sem hora no log
  });

  it("continua de um histórico anterior sem repetir, e a correção acha a data na publicação antiga", async () => {
    const antes = await lerHistoricoDeValor(cliente().c, VALOR_COTA, 100n, 550n);
    expect(antes.map((e) => e.bloco)).toEqual([200, 500]);
    const { c, pedidos } = cliente();
    const depois = await lerHistoricoDeValor(c, VALOR_COTA, 551n, 915n, { anterior: antes });
    expect(pedidos.map((p) => [p.fromBlock, p.toBlock])).toEqual([[551n, 915n]]);
    expect(depois.map((e) => [e.tipo, e.snapshotId, e.versao, e.dataISO])).toEqual([
      ["PUBLICADO", 1, 1, "2026-12-01"],
      ["PUBLICADO", 2, 1, "2026-12-02"],
      ["CORRIGIDO", 2, 2, "2026-12-02"],
    ]);
    // ler de novo a mesma faixa não duplica
    const deNovo = await lerHistoricoDeValor(cliente().c, VALOR_COTA, 551n, 915n, { anterior: depois });
    expect(deNovo).toEqual(depois);
  });

  it("faixa recusada por ser grande é dividida, e faixa vazia não consulta nada", async () => {
    const { c, pedidos } = cliente({ limiteDeFaixa: 300n });
    expect(await lerHistoricoDeValor(c, VALOR_COTA, 100n, 915n)).toHaveLength(3);
    expect(pedidos.length).toBeGreaterThan(1);
    const vazio = cliente();
    expect(await lerHistoricoDeValor(vazio.c, VALOR_COTA, 916n, 915n)).toEqual([]);
    expect(vazio.pedidos).toEqual([]);
  });

  it("correção sem a publicação da foto no histórico é erro, não uma data inventada", async () => {
    await expect(lerHistoricoDeValor(cliente().c, VALOR_COTA, 550n, 915n)).rejects.toMatchObject({ codigo: "HISTORICO_INCOMPLETO" });
  });

  it("RPC que falha vira erro de leitura, nunca histórico vazio", async () => {
    const c: ClienteLeitura = { ...cliente().c, getLogs: async () => Promise.reject(new Error("fetch failed")) };
    await expect(lerHistoricoDeValor(c, VALOR_COTA, 100n, 915n)).rejects.toMatchObject({ name: "ErroDeLeitura" });
  });
});

describe("conferirHistoricoDeValor", () => {
  it("histórico que fecha com o valor atual de cada foto: nenhum problema", async () => {
    const historico = await lerHistoricoDeValor(cliente().c, VALOR_COTA, 100n, 915n);
    expect(conferirHistoricoDeValor(historico, VALORES)).toEqual([]);
  });

  it("acusa versão faltando, preço final diferente e foto que só um dos dois conhece", async () => {
    const historico = await lerHistoricoDeValor(cliente().c, VALOR_COTA, 100n, 915n);
    const semCorrecao = historico.filter((e) => e.tipo !== "CORRIGIDO");
    expect(conferirHistoricoDeValor(semCorrecao, VALORES).join(" ")).toMatch(/foto 2/);
    const outroPreco = { ...VALORES, "1": { ...VALORES["1"]!, precoCotaUSD6: "10200001" } };
    expect(conferirHistoricoDeValor(historico, outroPreco).join(" ")).toMatch(/foto 1/);
    const semFoto2 = { "1": VALORES["1"]! };
    expect(conferirHistoricoDeValor(historico, semFoto2).join(" ")).toMatch(/foto 2/);
    expect(conferirHistoricoDeValor([], VALORES)).toHaveLength(2);
  });
});
