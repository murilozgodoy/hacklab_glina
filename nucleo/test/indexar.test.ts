// indexar e lerSaldosNoContrato com um cliente de mentira. O teste contra o CotaToken de
// verdade fica em eventos.anvil.test.ts.
import { describe, expect, it } from "vitest";
import { createPublicClient, http } from "viem";
import { ErroDeLeitura, type LogLido } from "../src/eventos";
import { indexar, lerSaldosNoContrato, type ClienteDoIndexador, type EntradaDoIndexador } from "../src/indexar";
import type { Endereco } from "../src/tipos";
import { EXPLORADOR, JOAO, MARIA, REF, T0, tx } from "./apoio/fabrica";

const ZERO = "0x0000000000000000000000000000000000000000";
const TOKEN = `0x${"70".repeat(20)}` as Endereco;
const CADEADOS = `0x${"71".repeat(20)}` as Endereco;
const IMPRESSAO_MARIA = `0x${"0a".repeat(32)}`;
const u = (n: number) => BigInt(n) * 1_000_000n;

function log(tx_: number, bloco: number, logIndex: number, eventName: string, args: Record<string, unknown>): LogLido {
  return { eventName, args, blockNumber: BigInt(bloco), logIndex, transactionHash: tx(tx_), blockTimestamp: BigInt(T0 + bloco * 12) };
}

const LOGS = [
  log(1, 100, 0, "Transfer", { from: ZERO, to: MARIA, value: u(100) }),
  log(1, 100, 1, "Emissao", { para: MARIA, qtd: u(100), refPagamento: REF }),
  log(2, 150, 0, "Transfer", { from: MARIA, to: JOAO, value: u(30) }),
  log(3, 400, 0, "Transfer", { from: MARIA, to: JOAO, value: u(10) }),
];

/** Rede de mentira: o saldo de cada carteira num bloco é a soma dos Transfer até aquele bloco. */
function rede(
  opcoes: { blocoAtual: number; chainId?: number; semContrato?: boolean; saldoFalha?: string; saldoErrado?: string; cadeadoFalha?: boolean } = {
    blocoAtual: 1000,
  },
) {
  const blocosDoSaldo: bigint[] = [];
  const cliente: ClienteDoIndexador = {
    getChainId: async () => opcoes.chainId ?? 11155111,
    getCode: async () => (opcoes.semContrato ? "0x" : "0x6080"),
    getBlockNumber: async () => BigInt(opcoes.blocoAtual),
    getBlock: async (pedido) => {
      const numero = "blockTag" in pedido ? BigInt(opcoes.blocoAtual - 85) : pedido.blockNumber;
      return { number: numero, timestamp: BigInt(T0) + numero * 12n };
    },
    getLogs: async ({ fromBlock, toBlock }) =>
      LOGS.filter((l) => l.blockNumber !== null && l.blockNumber >= fromBlock && l.blockNumber <= toBlock),
    readContract: async ({ address, args, blockNumber }) => {
      const carteira = String(args?.[0]);
      if (address === CADEADOS) {
        // Cadeados de mentira: só a Maria tem cadeado, registrado no bloco 120.
        if (opcoes.cadeadoFalha) throw new Error("fetch failed");
        return carteira === MARIA && blockNumber! >= 120n ? IMPRESSAO_MARIA.toUpperCase().replace("0X", "0x") : `0x${"00".repeat(32)}`;
      }
      blocosDoSaldo.push(blockNumber!);
      if (carteira === opcoes.saldoFalha) throw new Error("pruned history unavailable");
      let saldo = 0n;
      for (const l of LOGS) {
        if (l.eventName !== "Transfer" || l.blockNumber! > blockNumber!) continue;
        if (l.args["to"] === carteira) saldo += l.args["value"] as bigint;
        if (l.args["from"] === carteira) saldo -= l.args["value"] as bigint;
      }
      return carteira === opcoes.saldoErrado ? saldo + 1n : saldo;
    },
  };
  return { cliente, blocosDoSaldo };
}

function entrada(cliente: ClienteDoIndexador, mudancas: Partial<EntradaDoIndexador> = {}): EntradaDoIndexador {
  return {
    cliente,
    rede: { chainId: 11155111, nome: "Sepolia", explorador: EXPLORADOR },
    contratos: { cotaToken: TOKEN, cadeados: CADEADOS, valorCota: TOKEN },
    blocoInicial: 90,
    geradoEm: "2026-12-02T18:00:00Z",
    // Nesta história o João só recebe por transferência; sem isto, cada envio a ele seria "destino sem cadastro".
    opcoesAnomalias: { cadastradas: [JOAO] },
    ...mudancas,
  };
}

describe("lerSaldosNoContrato", () => {
  it("lê cada carteira uma vez, no bloco pedido, e falha de consulta vira null (não zero)", async () => {
    const { cliente, blocosDoSaldo } = rede({ blocoAtual: 1000, saldoFalha: JOAO });
    const saldos = await lerSaldosNoContrato(cliente, TOKEN, [MARIA, MARIA.toUpperCase().replace("0X", "0x"), JOAO], 200n);
    expect(saldos).toEqual({ [MARIA]: u(70), [JOAO]: null });
    expect(blocosDoSaldo).toEqual([200n, 200n]);
  });

  it("resposta que não é um inteiro vira null", async () => {
    const leitor = { readContract: async () => "70" as unknown };
    expect(await lerSaldosNoContrato(leitor, TOKEN, [MARIA], 1n)).toEqual({ [MARIA]: null });
  });
});

describe("indexar", () => {
  it("lê os eventos confirmados e o saldo no mesmo bloco, e monta o cache consistente", async () => {
    const { cliente, blocosDoSaldo } = rede({ blocoAtual: 1000 });
    const cache = await indexar(entrada(cliente));
    expect(cache).toMatchObject({ blocoInicial: 90, blocoFinal: 915, geradoEm: "2026-12-02T18:00:00Z" });
    expect(cache.eventos).toHaveLength(4);
    expect(cache.carteiras[MARIA]).toMatchObject({ saldoOnChain: u(60).toString(), consistente: true, impressao: IMPRESSAO_MARIA });
    expect(cache.carteiras[JOAO]).toMatchObject({ saldoOnChain: u(40).toString(), consistente: true, impressao: null });
    expect(new Set(blocosDoSaldo)).toEqual(new Set([915n])); // o bloco finalizado, não a ponta
    expect(cache.anomalias).toEqual([]);
  });

  it("evento ainda não finalizado fica fora, e o saldo é comparado no bloco em que a leitura parou", async () => {
    const { cliente } = rede({ blocoAtual: 450 }); // finalizado: 365; a transferência do bloco 400 espera
    const cache = await indexar(entrada(cliente));
    expect(cache.blocoFinal).toBe(365);
    expect(cache.eventos).toHaveLength(3);
    expect(cache.carteiras[MARIA]).toMatchObject({ saldoOnChain: u(70).toString(), consistente: true });
  });

  it("continuar de um cache anterior não duplica nada", async () => {
    const antes = await indexar(entrada(rede({ blocoAtual: 450 }).cliente));
    const depois = await indexar(entrada(rede({ blocoAtual: 1000 }).cliente, { anterior: antes }));
    const deUmaVez = await indexar(entrada(rede({ blocoAtual: 1000 }).cliente));
    expect(depois).toEqual(deUmaVez);
    const repetido = await indexar(entrada(rede({ blocoAtual: 1000 }).cliente, { anterior: depois }));
    expect(repetido).toEqual(deUmaVez);
  });

  it("saldo do contrato diferente do histórico vira anomalia", async () => {
    const cache = await indexar(entrada(rede({ blocoAtual: 1000, saldoErrado: JOAO }).cliente));
    expect(cache.carteiras[JOAO]?.consistente).toBe(false);
    expect(cache.anomalias.map((a) => [a.tipo, a.carteira])).toEqual([["SALDO_DIVERGENTE", JOAO]]);
  });

  it("erros distintos: rede errada, endereço sem contrato e saldo que não pôde ser lido", async () => {
    const erro = async (opcoes: Parameters<typeof rede>[0]) =>
      indexar(entrada(rede(opcoes).cliente)).then(
        () => null,
        (e: unknown) => e,
      );
    const redeErrada = await erro({ blocoAtual: 1000, chainId: 84532 });
    expect(redeErrada).toBeInstanceOf(ErroDeLeitura);
    expect((redeErrada as ErroDeLeitura).codigo).toBe("REDE_ERRADA");

    const semContrato = await erro({ blocoAtual: 1000, semContrato: true });
    expect((semContrato as ErroDeLeitura).codigo).toBe("SEM_CONTRATO");

    // Cadeado que não pôde ser lido não vira "sem cadeado": tiraria a carteira da foto.
    const semCadeado = await erro({ blocoAtual: 1000, cadeadoFalha: true });
    expect(semCadeado).toBeInstanceOf(ErroDeLeitura);
    expect((semCadeado as ErroDeLeitura).message).toMatch(/cadeado/);

    const semSaldo = await erro({ blocoAtual: 1000, saldoFalha: MARIA });
    expect(semSaldo).toBeInstanceOf(ErroDeLeitura);
    expect((semSaldo as ErroDeLeitura).codigo).toBe("FONTE_INDISPONIVEL");
    expect((semSaldo as ErroDeLeitura).message).toMatch(/1 de 2 carteiras/);
  });

  it("passar impressoes pula a leitura do contrato Cadeados", async () => {
    const cache = await indexar(entrada(rede({ blocoAtual: 1000, cadeadoFalha: true }).cliente, { impressoes: {} }));
    expect(cache.carteiras[MARIA]?.impressao).toBeNull();
  });

  it("o cliente público do viem serve como ClienteDoIndexador (conferência de tipos)", () => {
    const cliente: ClienteDoIndexador = createPublicClient({ transport: http("http://127.0.0.1:8545") });
    expect(typeof cliente.getCode).toBe("function");
  });
});
