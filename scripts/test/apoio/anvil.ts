// Só para os testes: sobe um Anvil próprio numa porta livre (e o encerra pelo PID, nunca pelo nome:
// outras sessões também usam Anvil) e um intermediário de RPC que imita defeitos de RPC público.
// Nunca toca rede pública.
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { createServer as criarHttp, type Server } from "node:http";
import { createServer } from "node:net";
import { createPublicClient, http } from "viem";

/**
 * Hardforks em que a integração roda. "amsterdam" é o mais perto da Sepolia de hoje (o gás de criar
 * conta e de gravar dado novo bate a menos de 2% das estimativas da Sepolia, ver orcamento.test.ts);
 * "padrao" é o do Anvil sem --hardfork (regras antigas, ~7x mais barato). SETUP_HARDFORKS muda a lista.
 */
export const HARDFORKS: readonly string[] = (process.env["SETUP_HARDFORKS"]?.split(",").map((h) => h.trim()).filter(Boolean)) ?? ["amsterdam", "padrao"];
/** O hardfork padrão dos cenários: o mais perto da Sepolia. */
export const HARDFORK_PADRAO = "amsterdam";

export function temFoundry(): boolean {
  try {
    execFileSync("anvil", ["--version"], { stdio: "ignore" });
    execFileSync("forge", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export function portaLivre(): Promise<number> {
  return new Promise((ok, falha) => {
    const servidor = createServer();
    servidor.once("error", falha);
    servidor.listen(0, "127.0.0.1", () => {
      const endereco = servidor.address();
      const porta = typeof endereco === "object" && endereco !== null ? endereco.port : 0;
      servidor.close(() => ok(porta));
    });
  });
}

async function esperarNo(url: string): Promise<void> {
  const publico = createPublicClient({ transport: http(url), cacheTime: 0 });
  for (let tentativa = 0; ; tentativa++) {
    try {
      await publico.getBlockNumber();
      return;
    } catch (erro) {
      if (tentativa > 100) throw erro;
      await new Promise((r) => setTimeout(r, 100));
    }
  }
}

export type Anvil = {
  url: string;
  porta: number;
  hardfork: string;
  /** Encerra (pelo PID) e sobe de novo na mesma porta, do zero: imita um Anvil reiniciado. */
  reiniciar: () => Promise<void>;
  parar: () => void;
};

export async function subirAnvil(opcoes: { hardfork?: string; chainId?: number; blocoACada?: number } = {}): Promise<Anvil> {
  const hardfork = opcoes.hardfork ?? HARDFORK_PADRAO;
  const porta = await portaLivre();
  const args = [
    "--port",
    String(porta),
    "--silent",
    ...(hardfork === "padrao" ? [] : ["--hardfork", hardfork]),
    ...(opcoes.chainId === undefined ? [] : ["--chain-id", String(opcoes.chainId)]),
    ...(opcoes.blocoACada === undefined ? [] : ["--block-time", String(opcoes.blocoACada)]),
  ];
  let processo: ChildProcess = spawn("anvil", args, { stdio: "ignore" });
  const url = `http://127.0.0.1:${porta}`;
  await esperarNo(url);
  const parar = () => {
    if (processo.pid !== undefined && processo.exitCode === null) process.kill(processo.pid); // pelo PID, nunca pelo nome
  };
  return {
    url,
    porta,
    hardfork,
    parar,
    reiniciar: async () => {
      const velho = processo;
      const saiu = new Promise<void>((ok) => velho.once("exit", () => ok()));
      parar();
      await saiu;
      processo = spawn("anvil", args, { stdio: "ignore" });
      await esperarNo(url);
    },
  };
}

type Pedido = { jsonrpc: string; id: unknown; method: string; params?: unknown[] };
type Resposta = { jsonrpc: string; id: unknown; result?: unknown; error?: unknown };

/**
 * Intermediário de RPC na frente do Anvil. `mexer` pode trocar a resposta de um método (ex.: um nó
 * atrasado que devolve a vez (nonce) antiga, ou recibo nulo). Conta os métodos chamados.
 */
export async function subirIntermediario(
  alvo: string,
  mexer: (pedido: Pedido, resposta: Resposta) => Resposta = (_p, r) => r,
): Promise<{ url: string; contagem: Map<string, number>; fechar: () => Promise<void> }> {
  const contagem = new Map<string, number>();
  const um = async (p: Pedido): Promise<Resposta> => {
    contagem.set(p.method, (contagem.get(p.method) ?? 0) + 1);
    const r = (await (await fetch(alvo, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(p) })).json()) as Resposta;
    return mexer(p, r);
  };
  const servidor: Server = criarHttp((req, res) => {
    let corpo = "";
    req.on("data", (d) => (corpo += d));
    req.on("end", async () => {
      try {
        const pedido = JSON.parse(corpo) as Pedido | Pedido[];
        const saida = Array.isArray(pedido) ? await Promise.all(pedido.map(um)) : await um(pedido);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(saida));
      } catch {
        res.writeHead(500).end("erro no intermediário");
      }
    });
  });
  const porta = await portaLivre();
  await new Promise<void>((ok) => servidor.listen(porta, "127.0.0.1", () => ok()));
  return {
    url: `http://127.0.0.1:${porta}`,
    contagem,
    fechar: () => new Promise<void>((ok) => servidor.close(() => ok())),
  };
}
