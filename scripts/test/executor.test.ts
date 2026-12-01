// Executor do setup (scripts/setup/executor.ts) sobre uma rede de mentira: a procura de um passo em
// CONFLITO em cada RPC separado, o pedido da pessoa (--nao-minerou <hash>) e gravações em paralelo.
// Nada aqui toca rede nenhuma: as transações são assinadas aqui mesmo, com a chave PÚBLICA de
// desenvolvimento do Anvil, e nunca enviadas.
import { describe, expect, it } from "vitest";
import { keccak256, TransactionNotFoundError, TransactionReceiptNotFoundError, type Hex, type PublicClient, type TransactionReceipt } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { comAssinatura, comConflito, comRecibo, estadoNovo, type Estado, type RegistroDePasso } from "../setup/estado";
import { ErroDeConflito, Executor } from "../setup/executor";
import type { No, Rede } from "../setup/rede";

const DE = `0x${"a1".repeat(20)}` as const;
const hash = (n: number) => `0x${n.toString(16).padStart(64, "0")}` as Hex;
const assinada = (nonce: number): RegistroDePasso => ({ situacao: "assinada", de: DE, nonce, hash: hash(100 + nonce), bruta: "0x02ff", esperado: "success" });

/** Uma transação que um nó conhece: em bloco ou pendente, com quem assinou, a vez e a chamada. */
type TxFalsa = { emBloco: boolean; from?: string; nonce?: number; to?: string | null; input?: Hex; bloco?: number };

/** Um nó de mentira: recibos, transações e vez (nonce) que ele conhece, e espera por bloco. */
type NoFalso = {
  recibos?: Record<string, { bloco: number; status?: "success" | "reverted" }>;
  transacoes?: Record<string, TxFalsa>;
  /** Vez (nonce) no bloco mais recente. */
  vez?: number;
  /** Vez (nonce) num bloco dado (o finalizado). Padrão: `vez`. */
  vezNoBloco?: (bloco: number) => number;
  /** Último bloco finalizado. `null`: o nó não conhece a etiqueta "finalized". Padrão: 1000. */
  finalizado?: number | null;
  /** Último bloco seguro ("safe"). `null`: o nó não conhece a etiqueta. Padrão: o finalizado. */
  seguro?: number | null;
  esperaDoBloco?: (b: number) => number;
  foraDoAr?: boolean;
  /** Só a consulta de recibo falha (ex.: limite de uso do RPC); o resto responde. */
  reciboQuebrado?: boolean;
  /** Só a consulta de transação falha; o resto responde. */
  transacaoQuebrada?: boolean;
};

function cliente(n: NoFalso): PublicClient {
  const fora = () => {
    if (n.foraDoAr) throw new Error("fora do ar");
  };
  return {
    getTransactionReceipt: async ({ hash: h }: { hash: Hex }) => {
      fora();
      if (n.reciboQuebrado) throw new Error("429 too many requests");
      const r = n.recibos?.[h];
      if (r === undefined) throw new TransactionReceiptNotFoundError({ hash: h });
      return { blockNumber: BigInt(r.bloco), blockHash: hash(5000 + r.bloco), status: r.status ?? "success", gasUsed: 21000n, effectiveGasPrice: 1n } as unknown as TransactionReceipt;
    },
    getTransaction: async ({ hash: h }: { hash: Hex }) => {
      fora();
      if (n.transacaoQuebrada) throw new Error("429 too many requests");
      const t = n.transacoes?.[h];
      if (t === undefined) throw new TransactionNotFoundError({ hash: h });
      return { hash: h, blockNumber: t.emBloco ? BigInt(t.bloco ?? 1) : null, from: t.from ?? DE, nonce: t.nonce ?? 0, to: t.to === undefined ? null : t.to, input: t.input ?? "0x", value: 0n };
    },
    getTransactionCount: async ({ blockNumber }: { blockNumber?: bigint }) => {
      fora();
      if (blockNumber !== undefined && n.vezNoBloco !== undefined) return n.vezNoBloco(Number(blockNumber));
      return n.vez ?? 0;
    },
    getBlock: async ({ blockNumber, blockTag }: { blockNumber?: bigint; blockTag?: string }) => {
      if (blockTag === "finalized" || blockTag === "safe") {
        fora();
        const finalizado = n.finalizado === undefined ? 1000 : n.finalizado;
        const numero = blockTag === "finalized" ? finalizado : n.seguro === undefined ? finalizado : n.seguro;
        if (numero === null) throw new Error(`invalid block tag: ${blockTag}`);
        return { number: BigInt(numero), hash: hash(5000 + numero), timestamp: 1_796_126_400n + BigInt(numero) * 12n };
      }
      await new Promise((ok) => setTimeout(ok, n.esperaDoBloco?.(Number(blockNumber)) ?? 0));
      return { number: blockNumber, timestamp: 1_796_126_400n + blockNumber! * 12n };
    },
  } as unknown as PublicClient;
}

function executor(estado: Estado, nos: NoFalso[], chainId = 11155111) {
  const lista: No[] = nos.map((n, i) => ({ nome: i === 0 ? "principal" : "reserva", publico: cliente(n) }));
  const rede: Rede = { publico: lista[0]!.publico, nos: lista, chainId, local: false, teste: null, intervaloMs: 1, esperaMaximaMs: 1000 };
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
    // Leitura que falha desiste logo: os testes não esperam as 5 tentativas de verdade.
    retentativa: { tentativas: 2, esperaMs: 1 },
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

  it("--nao-minerou com a transação achada minerada: o pedido não é usado; o passo fica como feito e o setup para", async () => {
    const { ex } = executor(comPassoEmConflito(), [{ vez: 3, recibos: { [hash(102)]: { bloco: 9 } } }]);
    await expect(ex.resolverConflitos({ passo: "movimentos:003:c", hashDaVez: hash(777) })).rejects.toThrow(/--nao-minerou não foi usado: uma transação do passo foi achada minerada/);
    expect(ex.estado.passos["movimentos:003:c"]).toMatchObject({ situacao: "minerada", bloco: 9 });
    expect(ex.estado.conflitosResolvidos).toBeUndefined();
  });

  it("--nao-minerou com a vez ainda livre: nada de vez nova; o passo volta a esperar na MESMA vez", async () => {
    const { ex } = executor(comPassoEmConflito(), [{ vez: 2 }]);
    await ex.resolverConflitos({ passo: "movimentos:003:c", hashDaVez: hash(777) });
    expect(ex.estado.passos["movimentos:003:c"]).toMatchObject({ situacao: "assinada", nonce: 2, hash: hash(102), bruta: "0x02ff" });
    expect(ex.estado.conflitosResolvidos).toBeUndefined();
  });

  it("--nao-minerou com os RPCs discordando da vez: o CONFLITO continua", async () => {
    const { ex } = executor(comPassoEmConflito(), [{ vez: 3 }, { vez: 2 }]);
    await expect(ex.resolverConflitos({ passo: "movimentos:003:c", hashDaVez: hash(777) })).rejects.toThrow(ErroDeConflito);
    expect(ex.estado.passos["movimentos:003:c"]!.situacao).toBe("conflito");
  });
});

// ------------------------------------------------------------------ --nao-minerou <hash>
// Revisão 3, achado 1: um segundo operador, com a mesma frase e o mesmo estado, assina o MESMO
// passo na vez N com outra taxa, e a transação dele entra. A nossa nunca entra; o setup grava
// CONFLITO. Antes, --nao-minerou reassinava o passo numa vez nova: a emissão saía duas vezes.
// Agora a pessoa informa o hash da transação que ocupa a vez N, e o setup confere tudo sozinho.

// Chave PÚBLICA de desenvolvimento do Anvil: só assina aqui, nada é enviado.
const CONTA = privateKeyToAccount("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80");
const QUEM = CONTA.address.toLowerCase() as `0x${string}`;
const TOKEN = `0x${"cc".repeat(20)}` as const;
/** emitir(para, 100 cotas, referência): a chamada do passo. */
const EMITIR = `0x8b4d4a32${"00".repeat(12)}${"b2".repeat(20)}${(100_000_000).toString(16).padStart(64, "0")}${"ab".repeat(32)}` as Hex;
const OUTRA_CHAMADA = `0xa9059cbb${"00".repeat(12)}${"b3".repeat(20)}${(1).toString(16).padStart(64, "0")}` as Hex;
const ID = "movimentos:004:emitir";
const VEZ = 5;

/** Passo de emissão, vez 5, assinado de verdade (a bruta é lida para comparar a chamada), em CONFLITO. */
async function emissaoEmConflito(): Promise<{ estado: Estado; nossa: Hex }> {
  const bruta = await CONTA.signTransaction({ chainId: 11155111, type: "eip1559", nonce: VEZ, gas: 120_000n, to: TOKEN, data: EMITIR, value: 0n, maxFeePerGas: 3_000_000_000n, maxPriorityFeePerGas: 1_000_000_000n });
  const nossa = keccak256(bruta);
  let e = comAssinatura(estadoNovo(11155111, "0xab"), ID, { situacao: "assinada", de: QUEM, nonce: VEZ, hash: nossa, bruta, esperado: "success" });
  e = comConflito(e, ID, { motivo: "teste", vezNaRede: VEZ + 1, em: "2026-12-01T00:00:00.000Z" });
  return { estado: e, nossa };
}

const FORA = hash(0xf0ca);
/** Um nó que conhece a transação de fora (vez 5) no bloco 40, com o bloco 50 finalizado. */
function noComOcupante(tx: Partial<TxFalsa> = {}, extra: Partial<NoFalso> = {}): NoFalso {
  return {
    vez: VEZ + 1,
    finalizado: 50,
    transacoes: { [FORA]: { emBloco: true, from: CONTA.address, nonce: VEZ, to: TOKEN, input: EMITIR, bloco: 40, ...tx } },
    recibos: { [FORA]: { bloco: tx.bloco ?? 40 } },
    ...extra,
  };
}

describe("executor: --nao-minerou <hash> confere a transação que ocupa a vez do passo", () => {
  it("é a MESMA chamada do passo (mesmo destino e mesmos dados): o passo fica feito com esse hash, nada é reassinado, e o setup para avisando", async () => {
    const { estado, nossa } = await emissaoEmConflito();
    const { ex, gravados } = executor(estado, [noComOcupante(), noComOcupante()]);
    const erro = (await ex.resolverConflitos({ passo: ID, hashDaVez: FORA }).catch((e: unknown) => e)) as Error;
    expect(erro).toBeInstanceOf(Error);
    expect(erro.message).toMatch(/--nao-minerou não foi usado: a transação 0x0+f0ca, que ocupa a vez \(nonce\) 5, é a MESMA chamada deste passo/);
    expect(erro.message).toMatch(/Nada foi enviado/);
    expect(erro.message).toMatch(/outra execução do setup/);
    const r = ex.estado.passos[ID]!;
    expect(r).toMatchObject({ situacao: "minerada", hash: FORA, hashesAnteriores: [nossa], nonce: VEZ, bloco: 40, status: "success", assinadaFora: true });
    expect(r.bruta).toBeUndefined();
    expect(ex.estado.conflitosResolvidos).toBeUndefined();
    expect(gravados.at(-1)).toEqual(ex.estado);
    expect(ex.enviadas).toBe(0);
  });

  it("é OUTRA chamada: o registro vai para o histórico com o hash conferido, e o passo volta a ser novo (assinado de novo uma vez só)", async () => {
    const { estado, nossa } = await emissaoEmConflito();
    const { ex, gravados, linhas } = executor(estado, [noComOcupante({ input: OUTRA_CHAMADA }), noComOcupante({ input: OUTRA_CHAMADA })]);
    await ex.resolverConflitos({ passo: ID, hashDaVez: FORA });
    expect(ex.estado.passos[ID]).toBeUndefined();
    expect(ex.estado.conflitosResolvidos).toMatchObject([{ passo: ID, como: "nao-minerou", vezNaRede: VEZ + 1, hashDaVez: FORA, registro: { nonce: VEZ, hash: nossa } }]);
    expect(gravados.at(-1)).toEqual(ex.estado);
    expect(linhas.join("\n")).toMatch(/resolvido pela pessoa \(--nao-minerou\).*0x0+f0ca.*outra chamada/s);
    expect(ex.enviadas).toBe(0);
  });

  it("outro destino com os mesmos dados também é outra chamada", async () => {
    const { estado } = await emissaoEmConflito();
    const { ex } = executor(estado, [noComOcupante({ to: `0x${"dd".repeat(20)}` })]);
    await ex.resolverConflitos({ passo: ID, hashDaVez: FORA });
    expect(ex.estado.passos[ID]).toBeUndefined();
    expect(ex.estado.conflitosResolvidos).toHaveLength(1);
  });

  const recusas: [string, () => NoFalso[], RegExp][] = [
    ["assinada por outra carteira", () => [noComOcupante({ from: `0x${"ee".repeat(20)}` })], /foi assinada pela carteira 0xe{40}, e não pela carteira do passo/],
    ["com outra vez (nonce)", () => [noComOcupante({ nonce: VEZ + 1 })], /tem a vez \(nonce\) 6, e o passo usa a vez 5/],
    ["que o RPC não conhece", () => [{ vez: VEZ + 1, finalizado: 50 }], /o RPC principal não conhece a transação 0x0+f0ca/],
    ["ainda pendente", () => [noComOcupante({ emBloco: false }, { recibos: {} })], /ainda não está em bloco no RPC principal.*Espere/s],
    ["em bloco ainda não finalizado", () => [noComOcupante({ bloco: 60 })], /está no bloco 60, e o último bloco finalizado no RPC principal é o 50.*Espere/s],
    ["com a vez ainda não usada no bloco finalizado", () => [noComOcupante({}, { vezNoBloco: () => VEZ })], /no bloco finalizado 50, o RPC principal conta 5 transações da carteira.*Espere/s],
    ["finalizada num RPC, desconhecida no outro", () => [noComOcupante(), { vez: VEZ + 1, finalizado: 50 }], /o RPC reserva não conhece a transação/],
    ["em blocos diferentes em cada RPC", () => [noComOcupante(), noComOcupante({ bloco: 41 })], /os RPCs não concordam sobre o bloco da transação/],
  ];
  for (const [nome, nos, motivo] of recusas) {
    it(`hash ${nome}: recusado; o passo continua em CONFLITO, sem nada novo no estado`, async () => {
      const { estado } = await emissaoEmConflito();
      const { ex, gravados } = executor(estado, nos());
      const erro = (await ex.resolverConflitos({ passo: ID, hashDaVez: FORA }).catch((e: unknown) => e)) as Error;
      expect(erro).toBeInstanceOf(ErroDeConflito);
      expect(erro.message).toMatch(/--nao-minerou 0x0+f0ca recusado/);
      expect(erro.message).toMatch(motivo);
      expect(ex.estado).toEqual(estado);
      expect(gravados).toEqual([]);
    });
  }

  it("o hash informado é de uma transação do próprio passo: recusado (é atraso do RPC, não vez tomada)", async () => {
    const { estado, nossa } = await emissaoEmConflito();
    const { ex } = executor(estado, [noComOcupante()]);
    const erro = (await ex.resolverConflitos({ passo: ID, hashDaVez: nossa }).catch((e: unknown) => e)) as Error;
    expect(erro).toBeInstanceOf(ErroDeConflito);
    expect(erro.message).toMatch(/é uma transação deste próprio passo/);
    expect(ex.estado).toEqual(estado);
  });

  it("RPC sem a etiqueta \"finalized\": usa \"safe\", avisando; sem nenhuma das duas, recusa", async () => {
    const { estado } = await emissaoEmConflito();
    const comSafe = executor(estado, [noComOcupante({ input: OUTRA_CHAMADA }, { finalizado: null, seguro: 45 })]);
    await comSafe.ex.resolverConflitos({ passo: ID, hashDaVez: FORA });
    expect(comSafe.ex.estado.conflitosResolvidos).toHaveLength(1);
    expect(comSafe.linhas.join("\n")).toMatch(/ATENÇÃO: o RPC principal não informou o bloco "finalized".*"safe"/s);
    // "safe" abaixo do bloco da transação: espera
    const baixo = executor(estado, [noComOcupante({ input: OUTRA_CHAMADA }, { finalizado: null, seguro: 39 })]);
    await expect(baixo.ex.resolverConflitos({ passo: ID, hashDaVez: FORA })).rejects.toThrow(/último bloco seguro \("safe"\) no RPC principal é o 39/);
    const sem = executor(estado, [noComOcupante({ input: OUTRA_CHAMADA }, { finalizado: null, seguro: null })]);
    const erro = (await sem.ex.resolverConflitos({ passo: ID, hashDaVez: FORA }).catch((e: unknown) => e)) as Error;
    expect(erro).toBeInstanceOf(ErroDeConflito);
    expect(erro.message).toMatch(/o RPC principal não respondeu à conferência da transação 0x0+f0ca/);
    expect(sem.ex.estado).toEqual(estado);
  });

  it("estado sem a transação assinada do passo: não dá para comparar a chamada; recusado", async () => {
    const { estado } = await emissaoEmConflito();
    const { bruta: _b, ...semBruta } = estado.passos[ID]!;
    const e = { ...estado, passos: { [ID]: { ...semBruta, reassinar: true as const } } };
    const { ex } = executor(e, [noComOcupante()]);
    await expect(ex.resolverConflitos({ passo: ID, hashDaVez: FORA })).rejects.toThrow(/não guarda a transação assinada deste passo/);
    expect(ex.estado).toEqual(e);
  });

  // Revisão 3, mutante M1: erro do RPC na consulta do recibo (ou da transação) contado como "não achou".
  for (const quebra of ["reciboQuebrado", "transacaoQuebrada"] as const) {
    it(`M1: a reserva erra na consulta ${quebra === "reciboQuebrado" ? "do recibo" : "da transação"}, mas responde a vez: fica de fora, nunca conta como "não achou"`, async () => {
      const { estado } = await emissaoEmConflito();
      const { ex, linhas } = executor(estado, [noComOcupante({ input: OUTRA_CHAMADA }), noComOcupante({ input: OUTRA_CHAMADA }, { [quebra]: true })]);
      const erro = (await ex.resolverConflitos({ passo: ID, hashDaVez: FORA }).catch((e: unknown) => e)) as Error;
      expect(erro).toBeInstanceOf(ErroDeConflito);
      expect(erro.message).toMatch(/nem todos os RPCs responderam à procura das transações do passo \(responderam: principal; não responderam: reserva\)/);
      expect(linhas.join("\n")).toMatch(/o RPC reserva não respondeu à procura das transações do passo \(não foi possível consultar/);
      expect(ex.estado).toEqual(estado);
    }, 30_000);
  }

  // Revisão 3, mutante M2a: --nao-minerou aceito sem todos os RPCs terem respondido.
  it("M2a: --nao-minerou com a reserva fora do ar: recusado logo na procura, antes de conferir o hash", async () => {
    const { estado } = await emissaoEmConflito();
    const { ex } = executor(estado, [noComOcupante({ input: OUTRA_CHAMADA }), { foraDoAr: true }]);
    const erro = (await ex.resolverConflitos({ passo: ID, hashDaVez: FORA }).catch((e: unknown) => e)) as Error;
    expect(erro).toBeInstanceOf(ErroDeConflito);
    expect(erro.message).toMatch(/nem todos os RPCs responderam à procura das transações do passo \(responderam: principal; não responderam: reserva\)/);
    expect(ex.estado.passos[ID]!.situacao).toBe("conflito");
    expect(ex.estado.conflitosResolvidos).toBeUndefined();
  }, 30_000);

  it("a mensagem de CONFLITO ensina a achar o hash da vez no explorador, o que comparar e o comando exato", async () => {
    const { estado, nossa } = await emissaoEmConflito();
    const { ex } = executor(estado, [{ vez: VEZ + 1 }]);
    const erro = (await ex.resolverConflitos().catch((e: unknown) => e)) as Error;
    expect(erro.message).toContain(`https://sepolia.etherscan.io/tx/${nossa}`);
    expect(erro.message).toContain(`https://sepolia.etherscan.io/address/${QUEM}`);
    expect(erro.message).toMatch(/Nonce/);
    expect(erro.message).toMatch(/\bTo\b.*0xc{40}/s);
    expect(erro.message).toMatch(/Input Data.*0x8b4d4a32/s);
    expect(erro.message).toContain(`npm run setup -w scripts -- --confirmo-rede 11155111 --resolver-conflito ${ID} --nao-minerou <hash>`);
    expect(erro.message).toMatch(/finalizad/);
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
