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
const VALOR_COTA = `0x${"72".repeat(20)}` as Endereco;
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

const ADMIN = `0x${"ad".repeat(20)}`;
const PAPEL_ADMIN = `0x${"00".repeat(32)}`;
const LOGS_DE_PAPEL = [log(9, 95, 0, "RoleGranted", { role: PAPEL_ADMIN, account: ADMIN, sender: ADMIN })];

// O mesmo ValorCota de mentira das consultas (readContract, abaixo), agora pelos eventos: foto 1
// publicada no bloco 200; foto 2 publicada no 500 e corrigida no 600 (historicoValor, seção 6.2).
const LOGS_DE_VALOR = [
  log(20, 200, 1, "ValorPublicado", { snapshotId: 1n, versao: 1, dataISO: "2026-12-01", precoCotaUSD6: 10_200_000n, cambioBRLporUSD6: 5_000_000n }),
  log(50, 500, 0, "ValorPublicado", { snapshotId: 2n, versao: 1, dataISO: "2026-12-02", precoCotaUSD6: 10_250_000n, cambioBRLporUSD6: 5_050_000n }),
  log(60, 600, 2, "ValorCorrigido", { snapshotId: 2n, versao: 2, novoPrecoCotaUSD6: 10_300_000n, novoCambioBRLporUSD6: 5_050_000n, motivo: "preço digitado errado" }),
];

/** Rede de mentira: o saldo de cada carteira num bloco é a soma dos Transfer até aquele bloco. */
function rede(
  opcoes: {
    blocoAtual: number;
    chainId?: number;
    semContrato?: boolean;
    saldoFalha?: string;
    saldoErrado?: string;
    cadeadoFalha?: boolean;
    valorFalha?: boolean;
    /** Logs que o RPC "esquece" de devolver (nó atrasado que responde lista incompleta sem erro). */
    logsEsquecidos?: (l: LogLido) => boolean;
    /** Carteira que o contrato diz estar bloqueada, sem evento de bloqueio no histórico. */
    bloqueadaSemEvento?: string;
    /** Endereço configurado no lugar errado: o contrato de lá não tem a função e recusa a chamada. */
    naoEh?: "token" | "cadeados" | "valor";
    /** O contrato diz que ninguém tem papel (os eventos de papel do histórico ficaram velhos). */
    semPapeis?: boolean;
    /** O RPC não aceita a etiqueta "finalized": a leitura cai na margem fixa de 96 blocos. */
    semFinalizado?: boolean;
    /** Eventos do ValorCota que o RPC "esquece" de devolver. */
    logsDeValorEsquecidos?: (l: LogLido) => boolean;
  } = {
    blocoAtual: 1000,
  },
) {
  const blocosDoSaldo: bigint[] = [];
  const cliente: ClienteDoIndexador = {
    getChainId: async () => opcoes.chainId ?? 11155111,
    getCode: async () => (opcoes.semContrato ? "0x" : "0x6080"),
    getBlockNumber: async () => BigInt(opcoes.blocoAtual),
    getBlock: async (pedido) => {
      if ("blockTag" in pedido && opcoes.semFinalizado) throw new Error("invalid block tag: finalized");
      const numero = "blockTag" in pedido ? BigInt(opcoes.blocoAtual - 85) : pedido.blockNumber;
      return { number: numero, timestamp: BigInt(T0) + numero * 12n };
    },
    getLogs: async ({ address, fromBlock, toBlock }) =>
      address === VALOR_COTA
        ? LOGS_DE_VALOR.filter(
            (l) => l.blockNumber! >= fromBlock && l.blockNumber! <= toBlock && !opcoes.logsDeValorEsquecidos?.(l),
          )
        : [...LOGS, ...LOGS_DE_PAPEL].filter(
            (l) => l.blockNumber !== null && l.blockNumber >= fromBlock && l.blockNumber <= toBlock && !opcoes.logsEsquecidos?.(l),
          ),
    readContract: async ({ address, args, blockNumber, functionName }) => {
      const funcaoQueNaoExiste = () => Object.assign(new Error("execution reverted"), { name: "ContractFunctionRevertedError" });
      if (address === VALOR_COTA) {
        if (opcoes.naoEh === "valor" && functionName !== "ultimoSnapshot") throw funcaoQueNaoExiste();
        // ValorCota de mentira: foto 1 publicada no bloco 200; foto 2 no bloco 500, corrigida no 600.
        if (opcoes.valorFalha) throw new Error("fetch failed");
        const b = blockNumber!;
        if (functionName === "ultimoSnapshot") return b >= 500n ? 2n : b >= 200n ? 1n : 0n;
        if (functionName === "versaoAtual") return args?.[0] === 2n && b >= 600n ? 2 : 1;
        if (functionName === "motivoDe") return args?.[1] === 2 ? "preço digitado errado" : "";
        if (args?.[0] === 1n) return ["2026-12-01", 10_200_000n, 5_000_000n];
        return ["2026-12-02", args?.[1] === 2 ? 10_300_000n : 10_250_000n, 5_050_000n];
      }
      const carteira = String(args?.[0]);
      if (address === CADEADOS) {
        // Cadeados de mentira: só a Maria tem cadeado, registrado no bloco 120.
        if (opcoes.naoEh === "cadeados") throw funcaoQueNaoExiste();
        if (opcoes.cadeadoFalha) throw new Error("fetch failed");
        if (functionName === "impressaoUsada") return false;
        return carteira === MARIA && blockNumber! >= 120n ? IMPRESSAO_MARIA.toUpperCase().replace("0X", "0x") : `0x${"00".repeat(32)}`;
      }
      if (opcoes.naoEh === "token") throw funcaoQueNaoExiste();
      if (functionName === "totalSupply") {
        let oferta = 0n;
        for (const l of LOGS) {
          if (l.eventName !== "Transfer" || l.blockNumber! > blockNumber!) continue;
          const a = l.args as Record<string, unknown>;
          if (a["from"] === ZERO) oferta += a["value"] as bigint;
          if (a["to"] === ZERO) oferta -= a["value"] as bigint;
        }
        return oferta;
      }
      if (functionName === "bloqueada") return carteira === opcoes.bloqueadaSemEvento;
      if (functionName === "hasRole") return !opcoes.semPapeis && blockNumber! >= 95n;
      blocosDoSaldo.push(blockNumber!);
      if (carteira === opcoes.saldoFalha) throw new Error("pruned history unavailable");
      let saldo = 0n;
      for (const l of LOGS) {
        if (l.eventName !== "Transfer" || l.blockNumber! > blockNumber!) continue;
        const a = l.args as Record<string, unknown>;
        if (a["to"] === carteira) saldo += a["value"] as bigint;
        if (a["from"] === carteira) saldo -= a["value"] as bigint;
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
    contratos: { cotaToken: TOKEN, cadeados: CADEADOS, valorCota: VALOR_COTA },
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
    // preço e câmbio de cada foto, na versão mais nova; a foto 2 foi corrigida
    expect(cache.valores).toEqual({
      "1": { versao: 1, dataISO: "2026-12-01", precoCotaUSD6: "10200000", cambioBRLporUSD6: "5000000", corrigido: false },
      "2": {
        versao: 2,
        dataISO: "2026-12-02",
        precoCotaUSD6: "10300000",
        cambioBRLporUSD6: "5050000",
        corrigido: true,
        motivo: "preço digitado errado",
      },
    });
    expect(cache.anomalias.map((a) => [a.tipo, a.detalhe])).toEqual([
      ["VALOR_DESATUALIZADO", "situacao=CORRIGIDO;snapshotId=2;versao=2"],
    ]);
  });

  it("evento ainda não finalizado fica fora, e o saldo é comparado no bloco em que a leitura parou", async () => {
    const { cliente } = rede({ blocoAtual: 450 }); // finalizado: 365; a transferência do bloco 400 espera
    const cache = await indexar(entrada(cliente));
    expect(cache.blocoFinal).toBe(365);
    expect(cache.eventos).toHaveLength(3);
    expect(Object.keys(cache.valores)).toEqual(["1"]); // no bloco 365 só existia o valor da foto 1
    expect(cache.carteiras[MARIA]).toMatchObject({ saldoOnChain: u(70).toString(), consistente: true });
  });

  it("avisa até onde leu e de onde veio o limite: o bloco final da rede ou a margem de 96 blocos", async () => {
    const avisos: unknown[] = [];
    const final = await indexar(entrada(rede({ blocoAtual: 1000 }).cliente, { aoLer: (sobre) => avisos.push(sobre) }));
    expect(final.blocoFinal).toBe(915);
    expect(avisos).toEqual([{ ateBloco: 915, blocoAtual: 1000, blocoSeguro: 915, origemDoBlocoSeguro: "FINALIZADO" }]);

    avisos.length = 0;
    const margem = await indexar(entrada(rede({ blocoAtual: 1000, semFinalizado: true }).cliente, { aoLer: (sobre) => avisos.push(sobre) }));
    expect(margem.blocoFinal).toBe(904);
    expect(avisos).toEqual([{ ateBloco: 904, blocoAtual: 1000, blocoSeguro: 904, origemDoBlocoSeguro: "MARGEM" }]);
    // o cache não muda de formato (seção 6.2): a origem só vai para quem chamou
    expect(Object.keys(margem)).toEqual(Object.keys(final));
  });

  it("histórico do valor da cota: publicações e correções, em ordem, fechando com o valor atual de cada foto", async () => {
    const cache = await indexar(entrada(rede({ blocoAtual: 1000 }).cliente));
    expect(cache.historicoValor?.map((e) => [e.tipo, e.snapshotId, e.versao, e.dataISO, e.precoCotaUSD6, e.motivo, e.bloco])).toEqual([
      ["PUBLICADO", 1, 1, "2026-12-01", "10200000", null, 200],
      ["PUBLICADO", 2, 1, "2026-12-02", "10250000", null, 500],
      ["CORRIGIDO", 2, 2, "2026-12-02", "10300000", "preço digitado errado", 600],
    ]);
    // só até o bloco em que a leitura parou (finalizado 365: só a foto 1)
    const cedo = await indexar(entrada(rede({ blocoAtual: 450 }).cliente));
    expect(cedo.historicoValor?.map((e) => e.snapshotId)).toEqual([1]);
    // continuar de um cache anterior não duplica, e dá o mesmo que ler de uma vez
    const continuado = await indexar(entrada(rede({ blocoAtual: 1000 }).cliente, { anterior: cedo }));
    expect(continuado.historicoValor).toEqual(cache.historicoValor);
    // sem ler o ValorCota (valores informados por quem chamou), o cache sai sem o campo, como antes
    const semValorCota = await indexar(entrada(rede({ blocoAtual: 1000 }).cliente, { valores: {} }));
    expect(semValorCota.historicoValor).toBeUndefined();
  });

  it("histórico do valor que não fecha com o contrato (o RPC esqueceu a correção) não vira cache", async () => {
    const { cliente } = rede({ blocoAtual: 1000, logsDeValorEsquecidos: (l) => l.eventName === "ValorCorrigido" });
    await expect(indexar(entrada(cliente))).rejects.toMatchObject({ codigo: "HISTORICO_INCOMPLETO", message: expect.stringContaining("foto 2") });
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
    expect(cache.anomalias.filter((a) => a.tipo !== "VALOR_DESATUALIZADO").map((a) => [a.tipo, a.carteira])).toEqual([
      ["SALDO_DIVERGENTE", JOAO],
    ]);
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
    expect((semCadeado as ErroDeLeitura).message).toMatch(/cadeado/i);

    // Valor que não pôde ser lido não some do cache em silêncio.
    const semValor = await erro({ blocoAtual: 1000, valorFalha: true });
    expect(semValor).toBeInstanceOf(ErroDeLeitura);
    expect((semValor as ErroDeLeitura).message).toMatch(/ValorCota/);

    const semSaldo = await erro({ blocoAtual: 1000, saldoFalha: MARIA });
    expect(semSaldo).toBeInstanceOf(ErroDeLeitura);
    expect((semSaldo as ErroDeLeitura).codigo).toBe("FONTE_INDISPONIVEL");
    expect((semSaldo as ErroDeLeitura).message).toMatch(/1 de 2 carteiras/);
  });

  describe("histórico que não fecha com o contrato não vira cache (foto publicada não se corrige)", () => {
    const erro = async (opcoes: Parameters<typeof rede>[0], mudancas: Partial<EntradaDoIndexador> = {}) =>
      indexar(entrada(rede(opcoes).cliente, mudancas)).then(
        () => null,
        (e: unknown) => e as ErroDeLeitura,
      );

    it("bloco inicial depois da emissão: a soma do histórico não bate com o total de cotas do contrato", async () => {
      // Sem a emissão do bloco 100, a Maria aparece só enviando; a oferta lida é 100 e o histórico soma 0.
      const e = await erro({ blocoAtual: 1000 }, { blocoInicial: 120 });
      expect(e).toBeInstanceOf(ErroDeLeitura);
      expect(e?.codigo).toBe("HISTORICO_INCOMPLETO");
      expect(e?.message).toMatch(/100 cotas/);
    });

    it("RPC que devolve lista incompleta sem erro: a emissão sumiu e o indexador recusa", async () => {
      const e = await erro({ blocoAtual: 1000, logsEsquecidos: (l) => l.blockNumber === 100n });
      expect(e?.codigo).toBe("HISTORICO_INCOMPLETO");
    });

    it("cache anterior sem um evento: a continuação não esconde o buraco", async () => {
      const completo = await indexar(entrada(rede({ blocoAtual: 450 }).cliente));
      const furado = { ...completo, eventos: completo.eventos.filter((ev) => ev.bloco !== 100) };
      const e = await erro({ blocoAtual: 1000 }, { anterior: furado });
      expect(e?.codigo).toBe("HISTORICO_INCOMPLETO");
    });

    it("bloqueio que o contrato diz e o histórico não tem (ou o contrário) também recusa", async () => {
      const e = await erro({ blocoAtual: 1000, bloqueadaSemEvento: JOAO });
      expect(e?.codigo).toBe("HISTORICO_INCOMPLETO");
      expect(e?.message).toMatch(/bloque/);
    });

    it("papel que o histórico dá e o contrato nega recusa", async () => {
      const e = await erro({ blocoAtual: 1000, semPapeis: true });
      expect(e?.codigo).toBe("HISTORICO_INCOMPLETO");
      expect(e?.message).toMatch(/ADMIN/);
    });

    it("cache anterior sem a lista de papéis não é continuado: lê tudo de novo", async () => {
      const completo = await indexar(entrada(rede({ blocoAtual: 450 }).cliente));
      const { papeis: _fora, ...semPapeis } = completo;
      const cache = await indexar(entrada(rede({ blocoAtual: 1000 }).cliente, { anterior: semPapeis }));
      expect(cache.papeis).toEqual({ ADMIN: [ADMIN], EMISSOR: [], COMPLIANCE: [] });
    });
  });

  describe("endereço trocado no .env não passa por contrato vazio", () => {
    for (const [qual, nome] of [["token", "CotaToken"], ["cadeados", "Cadeados"], ["valor", "ValorCota"]] as const) {
      it(`o endereço do ${nome} aponta para outro contrato`, async () => {
        const e = await indexar(entrada(rede({ blocoAtual: 1000, naoEh: qual }).cliente)).then(
          () => null,
          (x: unknown) => x as ErroDeLeitura,
        );
        expect(e).toBeInstanceOf(ErroDeLeitura);
        expect(e?.codigo).toBe("CONTRATO_ERRADO");
        expect(e?.message).toContain(nome);
      });
    }
  });

  it("o cache traz quem tem cada papel, conferido com o contrato", async () => {
    const cache = await indexar(entrada(rede({ blocoAtual: 1000 }).cliente));
    expect(cache.papeis).toEqual({ ADMIN: [ADMIN], EMISSOR: [], COMPLIANCE: [] });
  });

  it("passar impressoes ou valores pula a leitura do contrato correspondente", async () => {
    const cache = await indexar(
      entrada(rede({ blocoAtual: 1000, cadeadoFalha: true, valorFalha: true }).cliente, { impressoes: {}, valores: {} }),
    );
    expect(cache.carteiras[MARIA]?.impressao).toBeNull();
    expect(cache.valores).toEqual({});
  });

  it("o cliente público do viem serve como ClienteDoIndexador (conferência de tipos)", () => {
    const cliente: ClienteDoIndexador = createPublicClient({ transport: http("http://127.0.0.1:8545") });
    expect(typeof cliente.getCode).toBe("function");
  });
});
