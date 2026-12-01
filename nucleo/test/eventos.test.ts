// lerEventos: faixas de blocos, id txHash:logIndex, sem duplicar, só blocos confirmados.
// Aqui o RPC é um cliente de mentira. O teste contra o CotaToken de verdade, no Anvil,
// fica em eventos.anvil.test.ts.
import { describe, expect, it } from "vitest";
import { createPublicClient, http } from "viem";
import {
  ABI_EVENTOS_COTA_TOKEN,
  ErroDeLeitura,
  dividirEmFaixas,
  juntarEventos,
  lerEventos,
  pareceLimiteDeFaixa,
  logParaEvento,
  type ClienteLeitura,
  type LogLido,
} from "../src/eventos";
import type { Endereco } from "../src/tipos";
import { JOAO, MARIA, REF, T0, tx } from "./apoio/fabrica";

const ZERO = "0x0000000000000000000000000000000000000000";
const TOKEN = `0x${"70".repeat(20)}` as Endereco;
const MARIA_CHECKSUM = `0x${MARIA.slice(2).toUpperCase()}`;

function log(
  n: { tx: number; bloco: number; logIndex: number; comHora?: boolean; removido?: boolean },
  eventName: string,
  args: Record<string, unknown>,
): LogLido {
  return {
    eventName,
    args,
    blockNumber: BigInt(n.bloco),
    logIndex: n.logIndex,
    transactionHash: tx(n.tx),
    ...(n.comHora === false ? {} : { blockTimestamp: BigInt(T0 + n.bloco * 12) }),
    ...(n.removido ? { removed: true } : {}),
  };
}

/** Cliente de mentira: guarda os logs e anota cada chamada. */
function clienteFalso(
  logs: LogLido[],
  blocoAtual: number,
  falhar?: (de: bigint, ate: bigint) => boolean,
  semFinalizado = false,
  mensagemDeErro = "query returned more than 10000 results",
) {
  const faixas: [bigint, bigint][] = [];
  const blocosConsultados: bigint[] = [];
  const cliente: ClienteLeitura = {
    getBlockNumber: async () => BigInt(blocoAtual),
    getLogs: async ({ fromBlock, toBlock }) => {
      faixas.push([fromBlock, toBlock]);
      if (falhar?.(fromBlock, toBlock)) throw new Error(mensagemDeErro);
      return logs.filter((l) => l.blockNumber !== null && l.blockNumber >= fromBlock && l.blockNumber <= toBlock);
    },
    getBlock: async (pedido) => {
      if ("blockTag" in pedido) {
        if (semFinalizado) throw new Error("invalid block tag: finalized");
        const finalizado = BigInt(blocoAtual - 85);
        return { number: finalizado, timestamp: BigInt(T0) + finalizado * 12n };
      }
      blocosConsultados.push(pedido.blockNumber);
      return { number: pedido.blockNumber, timestamp: BigInt(T0) + pedido.blockNumber * 12n };
    },
  };
  return { cliente, faixas, blocosConsultados };
}

describe("dividirEmFaixas", () => {
  it("corta o intervalo em pedaços do tamanho pedido, sem sobrar nem repetir bloco", () => {
    expect(dividirEmFaixas(0n, 2500n, 1000n)).toEqual([
      [0n, 999n],
      [1000n, 1999n],
      [2000n, 2500n],
    ]);
    expect(dividirEmFaixas(7n, 7n, 1000n)).toEqual([[7n, 7n]]);
    expect(dividirEmFaixas(8n, 7n, 1000n)).toEqual([]);
  });

  it("recusa tamanho de faixa menor que 1", () => {
    expect(() => dividirEmFaixas(0n, 10n, 0n)).toThrow();
  });
});

describe("logParaEvento", () => {
  const onde = { tx: 1, bloco: 10, logIndex: 3 };
  const comum = { id: `${tx(1)}:3`, bloco: 10, logIndex: 3, timestamp: T0 + 120, txHash: tx(1) };

  it("Transfer comum, com endereços em minúsculas e quantidade em texto", () => {
    const evento = logParaEvento(log(onde, "Transfer", { from: MARIA_CHECKSUM, to: JOAO, value: 30_000_000n }), T0 + 120);
    expect(evento).toEqual({ ...comum, tipo: "TRANSFERENCIA", de: MARIA, para: JOAO, quantidade: "30000000" });
  });

  it("Transfer vindo do endereço zero (emissão) e indo para o endereço zero (resgate)", () => {
    expect(logParaEvento(log(onde, "Transfer", { from: ZERO, to: MARIA, value: 1n }), 0)).toMatchObject({
      tipo: "TRANSFERENCIA",
      de: null,
      para: MARIA,
    });
    expect(logParaEvento(log(onde, "Transfer", { from: MARIA, to: ZERO, value: 1n }), 0)).toMatchObject({
      tipo: "TRANSFERENCIA",
      de: MARIA,
      para: null,
    });
  });

  it("Emissao, Resgate, Bloqueio e Desbloqueio", () => {
    expect(
      logParaEvento(log(onde, "Emissao", { para: MARIA, qtd: 100_000_000n, refPagamento: REF }), T0 + 120),
    ).toEqual({ ...comum, tipo: "EMISSAO", de: null, para: MARIA, quantidade: "100000000", extra: { refPagamento: REF } });
    expect(logParaEvento(log(onde, "Resgate", { carteira: MARIA, qtd: 40_000_000n }), T0 + 120)).toEqual({
      ...comum,
      tipo: "RESGATE",
      de: MARIA,
      para: null,
      quantidade: "40000000",
    });
    expect(logParaEvento(log(onde, "Bloqueio", { carteira: MARIA, motivo: "revisão" }), T0 + 120)).toEqual({
      ...comum,
      tipo: "BLOQUEIO",
      de: null,
      para: MARIA,
      quantidade: "0",
      extra: { motivo: "revisão" },
    });
    expect(logParaEvento(log(onde, "Desbloqueio", { carteira: MARIA }), T0 + 120)).toEqual({
      ...comum,
      tipo: "DESBLOQUEIO",
      de: null,
      para: MARIA,
      quantidade: "0",
    });
  });

  it("evento que não é do extrato (ex.: Approval) devolve null", () => {
    expect(logParaEvento(log(onde, "Approval", { owner: MARIA, spender: JOAO, value: 1n }), 0)).toBeNull();
  });
});

describe("pareceLimiteDeFaixa", () => {
  it("reconhece recusas por faixa ou resposta grande demais, inclusive dentro de `cause`", () => {
    for (const mensagem of [
      "query returned more than 10000 results",
      "eth_getLogs is limited to a 1000 block range",
      "block range is too large",
      "exceed maximum block range: 50000",
      "Log response size exceeded",
    ]) {
      expect(pareceLimiteDeFaixa(new Error(mensagem)), mensagem).toBe(true);
      expect(pareceLimiteDeFaixa(new Error("falhou", { cause: { details: mensagem } })), mensagem).toBe(true);
    }
  });

  it("não confunde rede fora do ar, limite de chamadas e histórico podado com faixa grande", () => {
    for (const mensagem of ["fetch failed", "HTTP request failed. Status: 429", "rate limit exceeded", "4444 pruned history unavailable", ""]) {
      expect(pareceLimiteDeFaixa(new Error(mensagem)), mensagem).toBe(false);
    }
    expect(pareceLimiteDeFaixa(undefined)).toBe(false);
  });
});

describe("juntarEventos", () => {
  it("consultar de novo não duplica e mantém a ordem por bloco e logIndex", () => {
    const a = logParaEvento(log({ tx: 1, bloco: 10, logIndex: 0 }, "Transfer", { from: ZERO, to: MARIA, value: 5n }), 0)!;
    const b = logParaEvento(log({ tx: 2, bloco: 10, logIndex: 1 }, "Transfer", { from: MARIA, to: JOAO, value: 2n }), 0)!;
    const c = logParaEvento(log({ tx: 3, bloco: 9, logIndex: 7 }, "Transfer", { from: ZERO, to: JOAO, value: 1n }), 0)!;
    expect(juntarEventos([b, a], [a, c, b])).toEqual([c, a, b]);
  });
});

describe("lerEventos", () => {
  const logs = [
    log({ tx: 1, bloco: 100, logIndex: 0 }, "Transfer", { from: ZERO, to: MARIA, value: 100_000_000n }),
    log({ tx: 1, bloco: 100, logIndex: 1 }, "Emissao", { para: MARIA, qtd: 100_000_000n, refPagamento: REF }),
    log({ tx: 2, bloco: 1500, logIndex: 4 }, "Transfer", { from: MARIA, to: JOAO, value: 30_000_000n }),
    log({ tx: 3, bloco: 2995, logIndex: 0 }, "Bloqueio", { carteira: MARIA, motivo: "revisão" }),
  ];

  it("por padrão lê só até o bloco finalizado, em faixas de 2.000 (ADR 0026)", async () => {
    const { cliente, faixas } = clienteFalso(logs, 3000);
    const leitura = await lerEventos(cliente, { cotaToken: TOKEN }, 0n);

    expect(faixas).toEqual([
      [0n, 1999n],
      [2000n, 2915n],
    ]);
    expect(leitura).toMatchObject({ deBloco: 0, ateBloco: 2915, blocoAtual: 3000, blocoSeguro: 2915, origemDoBlocoSeguro: "FINALIZADO" });
    // o bloqueio do bloco 2995 ainda não está finalizado: fica de fora
    expect(leitura.eventos.map((e) => e.id)).toEqual([`${tx(1)}:0`, `${tx(1)}:1`, `${tx(2)}:4`]);
  });

  it("RPC que não informa o bloco finalizado: margem fixa de 96 blocos", async () => {
    const { cliente } = clienteFalso(logs, 3000, undefined, true);
    const leitura = await lerEventos(cliente, { cotaToken: TOKEN }, 0n);
    // e diz que o limite veio da margem, não do bloco final da rede (o indexador avisa no terminal)
    expect(leitura).toMatchObject({ ateBloco: 2904, blocoSeguro: 2904, origemDoBlocoSeguro: "MARGEM" });
  });

  it("com confirmacoes: 0 lê até a ponta e diz qual bloco já é seguro", async () => {
    const { cliente } = clienteFalso(logs, 3000);
    const leitura = await lerEventos(cliente, { cotaToken: TOKEN }, 0n, undefined, { confirmacoes: 0 });
    expect(leitura).toMatchObject({ ateBloco: 3000, blocoSeguro: 2915, origemDoBlocoSeguro: "FINALIZADO" });
    const aguardando = leitura.eventos.filter((e) => e.bloco > leitura.blocoSeguro);
    expect(aguardando.map((e) => e.id)).toEqual([`${tx(3)}:0`]);
  });

  it("rede nova, mais curta que a margem: nada é seguro ainda e nada é lido", async () => {
    const { cliente, faixas } = clienteFalso(logs, 40, undefined, true);
    const leitura = await lerEventos(cliente, { cotaToken: TOKEN }, 0n);
    expect(faixas).toEqual([]);
    expect(leitura).toMatchObject({ eventos: [], ateBloco: -1, blocoSeguro: -1, origemDoBlocoSeguro: "MARGEM" });
  });

  it("com número de confirmações, lê em faixas até a ponta menos esse número", async () => {
    const { cliente, faixas } = clienteFalso(logs, 3000);
    const leitura = await lerEventos(cliente, { cotaToken: TOKEN }, 0n, undefined, {
      tamanhoFaixa: 1000n,
      confirmacoes: 12,
    });

    expect(faixas).toEqual([
      [0n, 999n],
      [1000n, 1999n],
      [2000n, 2988n],
    ]);
    expect(leitura.blocoAtual).toBe(3000);
    expect(leitura.ateBloco).toBe(2988);
    // o bloqueio do bloco 2995 ainda não tem 12 confirmações: fica de fora
    expect(leitura.eventos.map((e) => e.id)).toEqual([`${tx(1)}:0`, `${tx(1)}:1`, `${tx(2)}:4`]);
    expect(leitura.eventos[2]).toMatchObject({ tipo: "TRANSFERENCIA", de: MARIA, para: JOAO, quantidade: "30000000" });
  });

  it("o bloco final pedido vale quando é menor que o último confirmado", async () => {
    const { cliente, faixas } = clienteFalso(logs, 3000);
    const leitura = await lerEventos(cliente, { cotaToken: TOKEN }, 50n, 200n, { tamanhoFaixa: 1000n });
    expect(faixas).toEqual([[50n, 200n]]);
    expect(leitura.ateBloco).toBe(200);
    expect(leitura.eventos).toHaveLength(2);
  });

  it("traz também os papéis concedidos e revogados, fora da lista do extrato", async () => {
    const EMISSOR = `0x${"e1".repeat(32)}`;
    const comPapeis = [
      log({ tx: 9, bloco: 90, logIndex: 0 }, "RoleGranted", { role: EMISSOR.toUpperCase().replace("0X", "0x"), account: MARIA_CHECKSUM, sender: JOAO }),
      ...logs,
      log({ tx: 10, bloco: 1600, logIndex: 2 }, "RoleRevoked", { role: EMISSOR, account: MARIA, sender: JOAO }),
    ];
    const { cliente } = clienteFalso(comPapeis, 5000);
    const leitura = await lerEventos(cliente, { cotaToken: TOKEN }, 0n);
    expect(leitura.eventos).toHaveLength(4); // os papéis não entram no extrato
    expect(leitura.eventosDePapel).toEqual([
      { id: `${tx(9)}:0`, tipo: "CONCEDIDO", papel: EMISSOR, conta: MARIA, bloco: 90, logIndex: 0, txHash: tx(9) },
      { id: `${tx(10)}:2`, tipo: "REVOGADO", papel: EMISSOR, conta: MARIA, bloco: 1600, logIndex: 2, txHash: tx(10) },
    ]);
  });

  it("zero não é erro: faixa sem eventos devolve lista vazia", async () => {
    const { cliente } = clienteFalso([], 3000);
    const leitura = await lerEventos(cliente, { cotaToken: TOKEN }, 0n);
    expect(leitura.eventos).toEqual([]);
  });

  it("ainda sem blocos confirmados depois do bloco inicial: não consulta nada", async () => {
    const { cliente, faixas } = clienteFalso(logs, 3000);
    const leitura = await lerEventos(cliente, { cotaToken: TOKEN }, 2995n, undefined, { confirmacoes: 12 });
    expect(faixas).toEqual([]);
    expect(leitura).toMatchObject({ eventos: [], deBloco: 2995, ateBloco: 2994, blocoAtual: 3000 });
  });

  it("log repetido pelo RPC e log removido por reorganização não entram duas vezes nem ficam", async () => {
    const sujos = [
      ...logs,
      logs[2]!,
      log({ tx: 7, bloco: 1600, logIndex: 0, removido: true }, "Transfer", { from: MARIA, to: JOAO, value: 1n }),
    ];
    const { cliente } = clienteFalso(sujos, 5000);
    const leitura = await lerEventos(cliente, { cotaToken: TOKEN }, 0n);
    expect(leitura.eventos.map((e) => e.id)).toEqual([`${tx(1)}:0`, `${tx(1)}:1`, `${tx(2)}:4`, `${tx(3)}:0`]);
  });

  it("sem a hora no log, busca a hora do bloco uma vez por bloco", async () => {
    const semHora = [
      log({ tx: 1, bloco: 100, logIndex: 0, comHora: false }, "Transfer", { from: ZERO, to: MARIA, value: 5n }),
      log({ tx: 1, bloco: 100, logIndex: 1, comHora: false }, "Emissao", { para: MARIA, qtd: 5n, refPagamento: REF }),
      log({ tx: 2, bloco: 101, logIndex: 0, comHora: false }, "Transfer", { from: MARIA, to: JOAO, value: 1n }),
    ];
    const { cliente, blocosConsultados } = clienteFalso(semHora, 5000);
    const leitura = await lerEventos(cliente, { cotaToken: TOKEN }, 0n);
    expect(blocosConsultados).toEqual([100n, 101n]);
    expect(leitura.eventos.map((e) => e.timestamp)).toEqual([T0 + 1200, T0 + 1200, T0 + 1212]);
  });

  it("se o RPC recusa a faixa, tenta de novo com faixas menores", async () => {
    const { cliente, faixas } = clienteFalso(logs, 3012, (de, ate) => ate - de + 1n > 500n);
    const leitura = await lerEventos(cliente, { cotaToken: TOKEN }, 0n, 1999n, { tamanhoFaixa: 1000n });
    expect(leitura.eventos.map((e) => e.id)).toEqual([`${tx(1)}:0`, `${tx(1)}:1`, `${tx(2)}:4`]);
    expect(faixas).toEqual([
      [0n, 999n],
      [0n, 499n],
      [500n, 999n],
      [1000n, 1999n],
      [1000n, 1499n],
      [1500n, 1999n],
    ]);
  });

  it("RPC fora do ar vira erro de leitura na primeira falha, sem insistir com faixas menores", async () => {
    for (const mensagem of ["fetch failed", "pruned history unavailable", "Too Many Requests"]) {
      const { cliente, faixas } = clienteFalso(logs, 3000, () => true, false, mensagem);
      await expect(lerEventos(cliente, { cotaToken: TOKEN }, 0n), mensagem).rejects.toBeInstanceOf(ErroDeLeitura);
      expect(faixas, mensagem).toHaveLength(1);
    }
  });

  it("faixa mínima menor que 1 é recusada", async () => {
    const { cliente } = clienteFalso(logs, 3000);
    await expect(lerEventos(cliente, { cotaToken: TOKEN }, 0n, undefined, { faixaMinima: 0n })).rejects.toBeInstanceOf(RangeError);
  });

  it("RPC que recusa todas as faixas vira erro de leitura, nunca lista vazia", async () => {
    const { cliente } = clienteFalso(logs, 3000, () => true);
    await expect(lerEventos(cliente, { cotaToken: TOKEN }, 0n)).rejects.toBeInstanceOf(ErroDeLeitura);

    const semRede: ClienteLeitura = {
      ...cliente,
      getBlockNumber: async () => {
        throw new Error("fetch failed");
      },
    };
    await expect(lerEventos(semRede, { cotaToken: TOKEN }, 0n)).rejects.toBeInstanceOf(ErroDeLeitura);
  });

  it("o cliente público do viem serve como ClienteLeitura (conferência de tipos)", () => {
    const viem = createPublicClient({ transport: http("http://127.0.0.1:8545") });
    const cliente: ClienteLeitura = viem;
    expect(typeof cliente.getLogs).toBe("function");
    expect(ABI_EVENTOS_COTA_TOKEN.map((e) => e.name)).toEqual([
      "Transfer",
      "Emissao",
      "Bloqueio",
      "Desbloqueio",
      "Resgate",
      "RoleGranted",
      "RoleRevoked",
    ]);
  });
});
