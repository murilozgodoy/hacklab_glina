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

/** Sobe um RPC de mentira; `responder(n)` decide a resposta da n-ésima chamada (a partir de 1). */
async function rpcFalso(responder: (n: number) => Resposta): Promise<{ url: string; chamadas: () => number }> {
  let n = 0;
  const servidor = createServer((req, res) => {
    let corpo = "";
    req.on("data", (p) => (corpo += p));
    req.on("end", () => {
      const { id } = JSON.parse(corpo) as { id: number };
      const r = responder(++n);
      res.writeHead(r.status ?? 200, { "content-type": "application/json" });
      if ((r.status ?? 200) !== 200) return res.end(JSON.stringify({ error: "Too Many Requests" }));
      res.end(JSON.stringify(r.erro ? { jsonrpc: "2.0", id, error: r.erro } : { jsonrpc: "2.0", id, result: r.resultado }));
    });
  });
  servidores.push(servidor);
  await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`, chamadas: () => n };
}

const SEM_ESTADO = { erro: { code: -32000, message: "missing trie node 0xabc (path ) state not available" } };
const LIMITE = { erro: { code: -32005, message: "rate limit exceeded" } };
const REVERTEU = { erro: { code: 3, message: "execution reverted", data: "0x" } as { code: number; message: string } };
const OK = { resultado: "0x2a" };
const pedir = (urls: string[], o = {}) =>
  transporteTolerante(urls, { esperaMs: 1, esperaNoLimite: { esperaInicialMs: 1, tentativas: 1 }, ...o })({}).request({ method: "eth_call", params: [{ to: "0x" + "11".repeat(20), data: "0x" }, "0x1"] });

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
    expect(() => transporteTolerante([])).toThrow(/pelo menos um RPC/);
    expect(() => transporteTolerante(["ftp://x"])).toThrow(/http/);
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
