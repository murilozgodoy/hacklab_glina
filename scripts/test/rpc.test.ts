// Transporte dos comandos que leem a rede em lotes (scripts/rpc.ts). RPC público limita rajadas: o thirdweb,
// medido em 01/12, recusa com HTTP 429 depois de umas 36 chamadas em 3,5 s, manda "Retry-After: 0" e volta a
// responder cerca de 1,2 s depois. O viem lê esse 0 como "tente já" e gasta as 3 tentativas dele na hora.
// Aqui: a espera da recusa, sem rede (relógio de mentira), e um servidor local que imita o thirdweb.
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BaseError, ContractFunctionRevertedError, createPublicClient, encodeErrorResult, http, parseAbi } from "viem";
import { fetchQueEsperaOLimite, nomeDaRecusa, transporteDosComandos } from "../rpc";

/** Um fetch de mentira que devolve, em ordem, as respostas dadas (a última se repete). */
function respostas(...lista: { status: number; retryAfter?: string }[]) {
  const chamadas: (RequestInit | undefined)[] = [];
  const fetchBase = async (_entrada: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const r = lista[Math.min(chamadas.length, lista.length - 1)]!;
    chamadas.push(init);
    const headers = r.retryAfter === undefined ? undefined : { "retry-after": r.retryAfter };
    return new Response(r.status === 200 ? '{"jsonrpc":"2.0","id":1,"result":"0x1"}' : "limite", { status: r.status, headers });
  };
  const esperas: number[] = [];
  const esperar = async (ms: number) => {
    esperas.push(ms);
  };
  return { fetchBase, chamadas, esperas, esperar };
}

const PEDIDO: RequestInit = { method: "POST", body: '{"jsonrpc":"2.0","id":1,"method":"eth_blockNumber"}' };

describe("espera da recusa por limite (429)", () => {
  it("espera e repete o mesmo pedido até ele passar, com espera que dobra", async () => {
    const f = respostas({ status: 429, retryAfter: "0" }, { status: 429, retryAfter: "0" }, { status: 200 });
    const resposta = await fetchQueEsperaOLimite(f)("http://rpc", PEDIDO);
    expect(resposta.status).toBe(200);
    expect(f.chamadas).toHaveLength(3);
    expect(f.chamadas.every((init) => init?.body === PEDIDO.body)).toBe(true);
    expect(f.esperas).toEqual([500, 1000]);
  });

  it("'Retry-After: 0' (o do thirdweb) não zera a espera; um Retry-After maior manda, até o teto", async () => {
    const zero = respostas({ status: 429, retryAfter: "0" }, { status: 200 });
    await fetchQueEsperaOLimite(zero)("http://rpc", PEDIDO);
    expect(zero.esperas).toEqual([500]);

    const tres = respostas({ status: 429, retryAfter: "3" }, { status: 200 });
    await fetchQueEsperaOLimite(tres)("http://rpc", PEDIDO);
    expect(tres.esperas).toEqual([3000]);

    const enorme = respostas({ status: 429, retryAfter: "120" }, { status: 200 });
    await fetchQueEsperaOLimite(enorme)("http://rpc", PEDIDO);
    expect(enorme.esperas).toEqual([8000]);

    const lixo = respostas({ status: 429, retryAfter: "amanhã" }, { status: 200 });
    await fetchQueEsperaOLimite(lixo)("http://rpc", PEDIDO);
    expect(lixo.esperas).toEqual([500]);
  });

  it("desiste depois de 5 esperas (15,5 s, dentro dos 30 s da chamada) e devolve a recusa ao viem", async () => {
    const f = respostas({ status: 429 });
    const resposta = await fetchQueEsperaOLimite(f)("http://rpc", PEDIDO);
    expect(resposta.status).toBe(429);
    expect(f.chamadas).toHaveLength(6);
    expect(f.esperas).toEqual([500, 1000, 2000, 4000, 8000]);
    expect(f.esperas.reduce((a, b) => a + b, 0)).toBeLessThan(30_000);
  });

  it("só o 429 espera: resposta boa e outros erros voltam na hora, para o viem decidir", async () => {
    for (const status of [200, 400, 403, 500, 502, 503]) {
      const f = respostas({ status }, { status: 200 });
      const resposta = await fetchQueEsperaOLimite(f)("http://rpc", PEDIDO);
      expect(resposta.status, String(status)).toBe(status);
      expect(f.chamadas, String(status)).toHaveLength(1);
      expect(f.esperas, String(status)).toEqual([]);
    }
  });

  it("chamada já cancelada (tempo-limite do viem) não espera nem repete", async () => {
    const f = respostas({ status: 429 }, { status: 200 });
    const controle = new AbortController();
    controle.abort();
    const resposta = await fetchQueEsperaOLimite(f)("http://rpc", { ...PEDIDO, signal: controle.signal });
    expect(resposta.status).toBe(429);
    expect(f.chamadas).toHaveLength(1);
    expect(f.esperas).toEqual([]);
  });
});

/**
 * Servidor local que imita o thirdweb: no máximo `maximo` pedidos por janela de `janelaMs`; além disso,
 * HTTP 429 com "Retry-After: 0". Responde a qualquer método JSON-RPC com "0x1".
 */
function servidorComLimite(maximo: number, janelaMs: number) {
  let inicio = Date.now();
  let naJanela = 0;
  const contagem = { ok: 0, recusados: 0 };
  const servidor: Server = createServer((pedido, resposta) => {
    let corpo = "";
    pedido.on("data", (parte) => (corpo += parte));
    pedido.on("end", () => {
      const agora = Date.now();
      if (agora - inicio >= janelaMs) {
        inicio = agora;
        naJanela = 0;
      }
      if (++naJanela > maximo) {
        contagem.recusados++;
        resposta.writeHead(429, { "retry-after": "0", "content-type": "text/plain" }).end("public-good RPC with strict rate limits");
        return;
      }
      contagem.ok++;
      const { id } = JSON.parse(corpo) as { id: number };
      resposta.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id, result: "0x1" }));
    });
  });
  return { servidor, contagem };
}

describe("com um RPC que limita rajadas como o thirdweb (servidor local)", () => {
  const { servidor, contagem } = servidorComLimite(6, 400);
  let url = "";
  beforeAll(async () => {
    await new Promise<void>((ok) => servidor.listen(0, "127.0.0.1", ok));
    const endereco = servidor.address();
    url = `http://127.0.0.1:${typeof endereco === "object" && endereco !== null ? endereco.port : 0}`;
  });
  afterAll(() => new Promise<void>((ok) => servidor.close(() => ok())));

  /** 40 chamadas em lotes de 4, como o indexador lê saldos e cadeados. */
  async function rajada(transporte: ReturnType<typeof http>): Promise<number> {
    const cliente = createPublicClient({ transport: transporte, cacheTime: 0 });
    let falhas = 0;
    for (let lote = 0; lote < 10; lote++) {
      const resultados = await Promise.allSettled([0, 1, 2, 3].map(() => cliente.request({ method: "eth_blockNumber" })));
      falhas += resultados.filter((r) => r.status === "rejected").length;
    }
    return falhas;
  }

  it("o transporte padrão do viem falha (é o defeito visto na Sepolia)", async () => {
    expect(await rajada(http(url, { timeout: 10_000 }))).toBeGreaterThan(0);
  });

  it("o transporte dos comandos passa as 40 de 40, esperando a janela", async () => {
    const antes = contagem.recusados;
    expect(await rajada(transporteDosComandos(url, { timeout: 10_000, esperaInicialMs: 100 }))).toBe(0);
    expect(contagem.recusados).toBeGreaterThan(antes); // houve recusa, e a espera resolveu
  }, 30_000);
});

describe("nome da recusa do contrato, para a mensagem de erro", () => {
  const ABI = parseAbi(["function publicarRaiz(uint64,bytes32,uint64,uint32)", "error RaizJaPublicada(uint64 snapshotId)"]);
  const dados = encodeErrorResult({ abi: ABI, errorName: "RaizJaPublicada", args: [1n] });

  it("com a ABI que tem o erro: nome e argumentos, mesmo embrulhado em outros erros", () => {
    const recusa = new ContractFunctionRevertedError({ abi: ABI, data: dados, functionName: "publicarRaiz" });
    expect(nomeDaRecusa(recusa)).toBe("RaizJaPublicada(1)");
    expect(nomeDaRecusa(new BaseError("a estimativa falhou", { cause: recusa }))).toBe("RaizJaPublicada(1)");
  });

  it("sem o erro na ABI (o defeito visto no ensaio): ao menos o seletor", () => {
    const soAFuncao = parseAbi(["function publicarRaiz(uint64,bytes32,uint64,uint32)"]);
    const recusa = new ContractFunctionRevertedError({ abi: soAFuncao, data: dados, functionName: "publicarRaiz" });
    expect(nomeDaRecusa(recusa)).toBe("0x6bc26213");
  });

  it("erro que não é recusa do contrato não tem nome", () => {
    expect(nomeDaRecusa(new Error("rede fora do ar"))).toBeUndefined();
    expect(nomeDaRecusa(new BaseError("tempo esgotado"))).toBeUndefined();
    expect(nomeDaRecusa("texto")).toBeUndefined();
  });
});
