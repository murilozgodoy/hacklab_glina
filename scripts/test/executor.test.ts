// Executor do setup (scripts/setup/executor.ts) sobre uma rede de mentira: a procura de um passo em
// CONFLITO em cada RPC separado, o pedido da pessoa (--nao-minerou) e gravações em paralelo.
// Nada aqui toca rede nenhuma.
import { describe, expect, it } from "vitest";
import { TransactionNotFoundError, TransactionReceiptNotFoundError, type Hex, type PublicClient, type TransactionReceipt } from "viem";
import { comAssinatura, comConflito, comRecibo, estadoNovo, type Estado, type RegistroDePasso } from "../setup/estado";
import { ErroDeConflito, Executor } from "../setup/executor";
import type { No, Rede } from "../setup/rede";

const DE = `0x${"a1".repeat(20)}` as const;
const hash = (n: number) => `0x${n.toString(16).padStart(64, "0")}` as Hex;
const assinada = (nonce: number): RegistroDePasso => ({ situacao: "assinada", de: DE, nonce, hash: hash(100 + nonce), bruta: "0x02ff", esperado: "success" });

/** Um nó de mentira: recibos, transações e vez (nonce) que ele conhece, e espera por bloco. */
type NoFalso = { recibos?: Record<string, { bloco: number }>; transacoes?: Record<string, { emBloco: boolean }>; vez?: number; esperaDoBloco?: (b: number) => number; foraDoAr?: boolean };

function cliente(n: NoFalso): PublicClient {
  const fora = () => {
    if (n.foraDoAr) throw new Error("fora do ar");
  };
  return {
    getTransactionReceipt: async ({ hash: h }: { hash: Hex }) => {
      fora();
      const r = n.recibos?.[h];
      if (r === undefined) throw new TransactionReceiptNotFoundError({ hash: h });
      return { blockNumber: BigInt(r.bloco), status: "success", gasUsed: 21000n, effectiveGasPrice: 1n } as unknown as TransactionReceipt;
    },
    getTransaction: async ({ hash: h }: { hash: Hex }) => {
      fora();
      const t = n.transacoes?.[h];
      if (t === undefined) throw new TransactionNotFoundError({ hash: h });
      return { blockNumber: t.emBloco ? 1n : null };
    },
    getTransactionCount: async () => {
      fora();
      return n.vez ?? 0;
    },
    getBlock: async ({ blockNumber }: { blockNumber: bigint }) => {
      await new Promise((ok) => setTimeout(ok, n.esperaDoBloco?.(Number(blockNumber)) ?? 0));
      return { timestamp: 1_796_126_400n + blockNumber * 12n };
    },
  } as unknown as PublicClient;
}

function executor(estado: Estado, nos: NoFalso[]) {
  const lista: No[] = nos.map((n, i) => ({ nome: i === 0 ? "principal" : "reserva", publico: cliente(n) }));
  const rede: Rede = { publico: lista[0]!.publico, nos: lista, chainId: 11155111, local: false, teste: null, intervaloMs: 1, esperaMaximaMs: 1000 };
  const gravados: Estado[] = [];
  const linhas: string[] = [];
  const ex = new Executor({
    rede,
    contas: new Map(),
    estado,
    gravar: (e) => gravados.push(e),
    precoMaximo: 1n,
    tetoDoGasWei: 10n,
    confirmacoes: 0,
    explorador: "https://sepolia.etherscan.io",
    nomeDaCarteira: () => "EMISSOR",
    log: (m) => linhas.push(m),
  });
  return { ex, gravados, linhas };
}

const motivo = { motivo: "teste", vezNaRede: 3, em: "2026-12-01T00:00:00.000Z" };
/** Passo c, vez 2, com duas transações (90 e 102), em CONFLITO. */
function comPassoEmConflito(): Estado {
  let e = comAssinatura(estadoNovo(11155111, "0xab"), "movimentos:003:c", { ...assinada(2), hashesAnteriores: [hash(90)] });
  e = comConflito(e, "movimentos:003:c", motivo);
  return e;
}

describe("executor: passo em CONFLITO, procurado em cada RPC separado", () => {
  it("o principal não conhece, a reserva tem o recibo: sai do CONFLITO como minerado, sem a pessoa", async () => {
    const { ex, linhas } = executor(comPassoEmConflito(), [{ vez: 3 }, { vez: 3, recibos: { [hash(90)]: { bloco: 44 } } }]);
    await ex.resolverConflitos();
    expect(ex.estado.passos["movimentos:003:c"]).toMatchObject({ situacao: "minerada", hash: hash(90), hashesAnteriores: [hash(102)], nonce: 2, bloco: 44 });
    expect(linhas.join("\n")).toMatch(/resolvido sozinho.*RPC reserva/);
  });

  it("transação conhecida num nó, sem recibo: continua em CONFLITO e para, sem apagar nada", async () => {
    const { ex } = executor(comPassoEmConflito(), [{ vez: 3, transacoes: { [hash(102)]: { emBloco: true } } }]);
    const erro = await ex.resolverConflitos().catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroDeConflito);
    expect(ex.estado.passos["movimentos:003:c"]).toMatchObject({ situacao: "conflito", hash: hash(102), hashesAnteriores: [hash(90)] });
  });

  it("a mensagem lista os hashes com o link do explorador e diz o que fazer, sem prometer que rodar de novo resolve", async () => {
    const { ex } = executor(comPassoEmConflito(), [{ vez: 3 }]);
    const erro = (await ex.resolverConflitos().catch((e: unknown) => e)) as Error;
    expect(erro.message).toContain(`https://sepolia.etherscan.io/tx/${hash(102)}`);
    expect(erro.message).toContain(`https://sepolia.etherscan.io/tx/${hash(90)}`);
    expect(erro.message).toContain(`https://sepolia.etherscan.io/address/${DE}`);
    expect(erro.message).toMatch(/\(EMISSOR\) já usou a vez \(nonce\) 2 \(a rede conta 3 transações dela\)/);
    expect(erro.message).toContain("--resolver-conflito movimentos:003:c --nao-minerou");
    expect(erro.message).toMatch(/Nada foi apagado/);
  });

  it("um RPC fora do ar não conta como 'não achou'; com todos fora, para sem mudar nada", async () => {
    const { ex: so } = executor(comPassoEmConflito(), [{ foraDoAr: true }, { vez: 3, recibos: { [hash(102)]: { bloco: 7 } } }]);
    await so.resolverConflitos();
    expect(so.estado.passos["movimentos:003:c"]!.situacao).toBe("minerada");
    const { ex: nenhum } = executor(comPassoEmConflito(), [{ foraDoAr: true }]);
    await expect(nenhum.resolverConflitos()).rejects.toThrow(/nenhum RPC respondeu/);
    expect(nenhum.estado.passos["movimentos:003:c"]!.situacao).toBe("conflito");
  }, 60_000);

  it("--nao-minerou com a vez usada em todos os RPCs e nada achado: o registro vai para o histórico e o passo volta a ser novo", async () => {
    const { ex, gravados } = executor(comPassoEmConflito(), [{ vez: 3 }, { vez: 4 }]);
    await ex.resolverConflitos({ passo: "movimentos:003:c", naoMinerou: true });
    expect(ex.estado.passos["movimentos:003:c"]).toBeUndefined();
    expect(ex.estado.conflitosResolvidos).toMatchObject([{ passo: "movimentos:003:c", vezNaRede: 3, registro: { nonce: 2, hash: hash(102), hashesAnteriores: [hash(90)] } }]);
    expect(gravados.at(-1)).toEqual(ex.estado);
  });

  it("--nao-minerou com a transação achada minerada: o pedido não é usado; o passo fica como feito e o setup para", async () => {
    const { ex } = executor(comPassoEmConflito(), [{ vez: 3, recibos: { [hash(102)]: { bloco: 9 } } }]);
    await expect(ex.resolverConflitos({ passo: "movimentos:003:c", naoMinerou: true })).rejects.toThrow(/--nao-minerou não foi usado: uma transação do passo foi achada minerada/);
    expect(ex.estado.passos["movimentos:003:c"]).toMatchObject({ situacao: "minerada", bloco: 9 });
    expect(ex.estado.conflitosResolvidos).toBeUndefined();
  });

  it("--nao-minerou com a vez ainda livre: nada de vez nova; o passo volta a esperar na MESMA vez", async () => {
    const { ex } = executor(comPassoEmConflito(), [{ vez: 2 }]);
    await ex.resolverConflitos({ passo: "movimentos:003:c", naoMinerou: true });
    expect(ex.estado.passos["movimentos:003:c"]).toMatchObject({ situacao: "assinada", nonce: 2, hash: hash(102), bruta: "0x02ff" });
    expect(ex.estado.conflitosResolvidos).toBeUndefined();
  });

  it("--nao-minerou com os RPCs discordando da vez: o CONFLITO continua", async () => {
    const { ex } = executor(comPassoEmConflito(), [{ vez: 3 }, { vez: 2 }]);
    await expect(ex.resolverConflitos({ passo: "movimentos:003:c", naoMinerou: true })).rejects.toThrow(ErroDeConflito);
    expect(ex.estado.passos["movimentos:003:c"]!.situacao).toBe("conflito");
  });
});

describe("executor: gravações em paralelo não perdem marca", () => {
  it("dois recibos conferidos ao mesmo tempo (blocos com respostas em tempos diferentes) ficam os dois gravados", async () => {
    let e = estadoNovo(11155111, "0xab");
    for (const [id, nonce, bloco] of [["a", 0, 10], ["b", 1, 11]] as const) {
      e = comAssinatura(e, id, assinada(nonce));
      e = comRecibo(e, id, { bloco, timestamp: 1, status: "success", gasUsado: "21000", precoDoGas: "1" });
    }
    // A rede reorganizou: os dois passos estão em outros blocos. O bloco 20 demora a responder.
    const no = { vez: 2, recibos: { [hash(100)]: { bloco: 20 }, [hash(101)]: { bloco: 21 } }, esperaDoBloco: (b: number) => (b === 20 ? 60 : 1) };
    const { ex } = executor(e, [no]);
    await Promise.all([ex.conferirRecibos(["a"]), ex.conferirRecibos(["b"])]);
    expect(ex.estado.passos["a"]).toMatchObject({ situacao: "minerada", bloco: 20 });
    expect(ex.estado.passos["b"]).toMatchObject({ situacao: "minerada", bloco: 21 });
  });
});
