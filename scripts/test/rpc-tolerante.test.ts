// Leitura que aguenta os RPCs públicos da Sepolia: em 01/12 o publicnode devolveu, no meio de um
// lote, erro de nó sem o estado do bloco, e o thirdweb recusou por limite de chamadas. O snapshot
// parava na primeira. Aqui, um servidor local faz o papel de cada RPC.
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { transporteTolerante } from "../rpc-tolerante";

type Resposta = { status?: number; erro?: { code: number; message: string }; resultado?: unknown };

const servidores: Server[] = [];
afterEach(async () => {
  await Promise.all(servidores.splice(0).map((s) => new Promise((r) => s.close(r))));
});

const REDE = 11155111;

/**
 * Sobe um RPC de mentira; `responder(n)` decide a resposta da n-ésima chamada (a partir de 1).
 * O `eth_chainId` é respondido à parte, com a rede do servidor (padrão: a esperada), e não entra na conta;
 * `perguntasDeRede()` conta quantas vezes ele foi pedido.
 */
async function rpcFalso(
  responder: (n: number) => Resposta,
  o: { chainId?: number; rede?: (n: number) => Resposta } = {},
): Promise<{ url: string; chamadas: () => number; perguntasDeRede: () => number }> {
  let n = 0;
  let m = 0;
  const servidor = createServer((req, res) => {
    let corpo = "";
    req.on("data", (p) => (corpo += p));
    req.on("end", () => {
      const { id, method } = JSON.parse(corpo) as { id: number; method: string };
      const r = method === "eth_chainId" ? (o.rede?.(++m) ?? (++m, { resultado: `0x${(o.chainId ?? REDE).toString(16)}` })) : responder(++n);
      res.writeHead(r.status ?? 200, { "content-type": "application/json" });
      if ((r.status ?? 200) !== 200) return res.end(JSON.stringify({ error: "Too Many Requests" }));
      res.end(JSON.stringify(r.erro ? { jsonrpc: "2.0", id, error: r.erro } : { jsonrpc: "2.0", id, result: r.resultado }));
    });
  });
  servidores.push(servidor);
  await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`, chamadas: () => n, perguntasDeRede: () => m };
}

const SEM_ESTADO = { erro: { code: -32000, message: "missing trie node 0xabc (path ) state not available" } };
const LIMITE = { erro: { code: -32005, message: "rate limit exceeded" } };
const REVERTEU = { erro: { code: 3, message: "execution reverted", data: "0x" } as { code: number; message: string } };
const OK = { resultado: "0x2a" };
const pedir = (urls: string[], o = {}) =>
  transporteTolerante(urls, REDE, { esperaMs: 1, esperaNoLimite: { esperaInicialMs: 1, tentativas: 1 }, ...o })({}).request({ method: "eth_call", params: [{ to: "0x" + "11".repeat(20), data: "0x" }, "0x1"] });

describe("transporteTolerante: leitura que aguenta RPC público instável", () => {
  it("nó sem o estado do bloco (-32000) e limite de chamadas (-32005 e HTTP 429): tenta de novo e devolve a resposta", async () => {
    const principal = await rpcFalso((n) => [SEM_ESTADO, LIMITE, { status: 429 }][n - 1] ?? OK);
    await expect(pedir([principal.url])).resolves.toBe("0x2a");
    expect(principal.chamadas()).toBe(4);
  });

  it("principal fora do ar ou sempre sem estado: a reserva responde", async () => {
    const reserva = await rpcFalso(() => OK);
    await expect(pedir(["http://127.0.0.1:9", reserva.url])).resolves.toBe("0x2a");
    const semEstado = await rpcFalso(() => SEM_ESTADO);
    await expect(pedir([semEstado.url, reserva.url])).resolves.toBe("0x2a");
  });

  it("recusa do contrato (execution reverted) sai na primeira vez: tentar de novo não muda a resposta", async () => {
    const principal = await rpcFalso(() => REVERTEU);
    const reserva = await rpcFalso(() => OK);
    await expect(pedir([principal.url, reserva.url])).rejects.toThrow(/execution reverted/);
    expect(principal.chamadas()).toBe(1);
    expect(reserva.chamadas()).toBe(0);
  });

  it("tudo falhando: depois das tentativas, é erro (nunca uma resposta vazia nem zero)", async () => {
    const a = await rpcFalso(() => SEM_ESTADO);
    const b = await rpcFalso(() => LIMITE);
    await expect(pedir([a.url, b.url], { tentativas: 3 })).rejects.toThrow(/rate limit|missing trie node/);
    expect(a.chamadas()).toBe(3);
    expect(b.chamadas()).toBe(3);
  });

  it("a mensagem de erro não mostra a URL (pode levar chave de API)", async () => {
    const a = await rpcFalso(() => SEM_ESTADO);
    const comChave = a.url + "/v2/CHAVE-SECRETA";
    const erro = await pedir([comChave], { tentativas: 1 }).catch((e: unknown) => e);
    expect(String((erro as Error).message)).not.toContain("CHAVE-SECRETA");
  });

  it("precisa de pelo menos uma URL http(s)", () => {
    expect(() => transporteTolerante([], REDE)).toThrow(/pelo menos um RPC/);
    expect(() => transporteTolerante(["ftp://x"], REDE)).toThrow(/http/);
  });
});

describe("cada RPC é conferido: precisa estar na rede esperada (revisão de 01/12)", () => {
  // Antes, só o principal era conferido (pelo snapshot). Uma reserva de outra rede respondia o getBlock
  // da foto, e a data errada ia para o ValorCota, onde não se corrige.
  const avisos: string[] = [];
  const pedirComAviso = (urls: string[], o = {}) => pedir(urls, { avisar: (t: string) => avisos.push(t), ...o });
  afterEach(() => {
    avisos.length = 0;
  });

  it("principal fora do ar e reserva de OUTRA rede: erro claro, e a reserva nunca responde a leitura", async () => {
    const reserva = await rpcFalso(() => OK, { chainId: 84532 });
    const erro = await pedirComAviso(["http://127.0.0.1:9", reserva.url], { tentativas: 2 }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(Error);
    expect(String((erro as Error).message)).toMatch(/rede 84532.*esperada é a 11155111|11155111.*84532/s);
    expect(reserva.chamadas()).toBe(0);
    expect(reserva.perguntasDeRede()).toBe(1); // conferida uma vez só, e descartada
    expect(avisos.join("\n")).toMatch(/descartad/);
  });

  it("principal de OUTRA rede e reserva certa: a leitura sai da reserva, e o principal nunca responde a leitura", async () => {
    const principal = await rpcFalso(() => ({ resultado: "0x99" }), { chainId: 1 });
    const reserva = await rpcFalso(() => OK);
    await expect(pedirComAviso([principal.url, reserva.url])).resolves.toBe("0x2a");
    expect(principal.chamadas()).toBe(0);
    expect(reserva.chamadas()).toBe(1);
  });

  it("os dois de outras redes: erro que diz a rede de cada um e a esperada", async () => {
    const a = await rpcFalso(() => OK, { chainId: 1 });
    const b = await rpcFalso(() => OK, { chainId: 84532 });
    const erro = await pedirComAviso([a.url, b.url]).catch((e: unknown) => e);
    expect(String((erro as Error).message)).toMatch(/nenhum RPC está na rede 11155111/);
    expect(String((erro as Error).message)).toMatch(/rede 1\b/);
    expect(String((erro as Error).message)).toMatch(/rede 84532/);
    expect(String((erro as Error).message)).not.toContain(a.url);
    expect(a.chamadas() + b.chamadas()).toBe(0);
  });

  it("a rede é conferida uma vez por RPC, não a cada leitura", async () => {
    const principal = await rpcFalso(() => OK);
    const transporte = transporteTolerante([principal.url], REDE, { esperaMs: 1, avisar: () => {} })({});
    for (let i = 0; i < 3; i++) await transporte.request({ method: "eth_blockNumber" });
    expect(principal.chamadas()).toBe(3);
    expect(principal.perguntasDeRede()).toBe(1);
  });

  it("falha passageira ao perguntar a rede não descarta o RPC: pergunta de novo na rodada seguinte", async () => {
    const principal = await rpcFalso(() => OK, { rede: (m) => (m === 1 ? SEM_ESTADO : { resultado: `0x${REDE.toString(16)}` }) });
    await expect(pedirComAviso([principal.url])).resolves.toBe("0x2a");
    expect(principal.perguntasDeRede()).toBe(2);
  });

  it("a rede esperada precisa ser um número inteiro maior que zero", () => {
    expect(() => transporteTolerante(["http://127.0.0.1:9"], 0)).toThrow(/rede/);
    expect(() => transporteTolerante(["http://127.0.0.1:9"], Number.NaN)).toThrow(/rede/);
  });
});

describe("a recusa do contrato chega ao viem com os dados, para sair com nome", () => {
  it("o erro que sobe guarda o campo data da resposta (antes só o texto, e a recusa virava '0x6bc26213')", async () => {
    // RaizJaPublicada(1): seletor 0x6bc26213 e o argumento 1.
    const dados = "0x6bc26213" + "0".repeat(63) + "1";
    const { url } = await rpcFalso(() => ({ erro: { code: 3, message: "execution reverted", data: dados } as { code: number; message: string } }));
    const erro = await pedir([url]).catch((e: unknown) => e);
    let achado: unknown;
    for (let atual: unknown = erro; atual && typeof atual === "object" && achado === undefined; atual = (atual as { cause?: unknown }).cause) {
      achado = (atual as { data?: unknown }).data;
    }
    expect(achado).toBe(dados);
    expect(String((erro as Error).message)).not.toContain(url);
  });
});
