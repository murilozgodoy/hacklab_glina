// Apoio de rede do setup: cliente de leitura, insistência em leitura que falha e leitura dos
// dados de uma recusa. RPC público falha com frequência (ADR 0026): toda leitura passa por aqui.
import { createPublicClient, createTestClient, fallback, http, type Hex, type PublicClient, type TestClient } from "viem";

export const CHAIN_ID_ANVIL = 31337;

/**
 * As únicas redes em que o setup roda, com o nome e o explorador que vão para o enderecos.json.
 * Qualquer outra é recusada, inclusive a rede principal (1), seja qual for o argumento.
 */
const REDES: ReadonlyMap<number, { nome: string; explorador: string }> = new Map([
  [CHAIN_ID_ANVIL, { nome: "Anvil", explorador: "" }],
  [1337, { nome: "Rede local de teste", explorador: "" }],
  [11155111, { nome: "Sepolia", explorador: "https://sepolia.etherscan.io" }],
  [84532, { nome: "Base Sepolia", explorador: "https://sepolia.basescan.org" }],
]);
export const REDES_PERMITIDAS: ReadonlySet<number> = new Set(REDES.keys());

export function conferirRedePermitida(chainId: number): void {
  if (chainId === 1) {
    throw new Error("a rede 1 é a rede principal do Ethereum, com dinheiro de verdade: o setup nunca roda nela. Nada foi enviado.");
  }
  if (!REDES.has(chainId)) {
    throw new Error(
      `a rede ${chainId} não está na lista do setup (${[...REDES].map(([id, r]) => `${id} ${r.nome}`).join(", ")}). Nada foi enviado.`,
    );
  }
}

export const nomeDaRede = (chainId: number): string => REDES.get(chainId)?.nome ?? `rede ${chainId}`;
export const exploradorDaRede = (chainId: number): string => REDES.get(chainId)?.explorador ?? "";

// ------------------------------------------------------------------ URL do RPC fora das mensagens

const URL_QUALQUER = /\b((?:https?|wss?):\/\/)([^\s/?#"'<>`]+)([^\s"'<>`]*)/gi;

/**
 * Esconde URLs em textos de erro e de log: a URL de um RPC pago carrega a chave de API no caminho
 * ou na consulta. Fica só o servidor, sem credenciais. As URLs informadas são escondidas inteiras,
 * mesmo quando não parecem URL.
 */
export function ocultarUrls(texto: string, urls: readonly (string | undefined)[] = []): string {
  let t = texto;
  for (const u of urls) if (u !== undefined && u.trim() !== "") t = t.split(u.trim()).join("<RPC>");
  return t.replace(URL_QUALQUER, (_tudo, esquema: string, servidor: string, resto: string) => {
    const semCredenciais = servidor.includes("@") ? servidor.slice(servidor.lastIndexOf("@") + 1) : servidor;
    return `${esquema}${semCredenciais}${resto.length > 0 ? "/***" : ""}`;
  });
}

function textosDoErro(erro: unknown): string[] {
  const textos: string[] = [];
  for (let e: unknown = erro, i = 0; typeof e === "object" && e !== null && i < 8; i++) {
    const o = e as Record<string, unknown>;
    for (const chave of ["message", "shortMessage", "details", "url", "metaMessages", "body"]) {
      const v = o[chave];
      if (typeof v === "string") textos.push(v);
      else if (Array.isArray(v)) textos.push(...v.filter((x): x is string => typeof x === "string"));
      else if (v !== undefined && v !== null && chave === "body") textos.push(JSON.stringify(v));
    }
    e = o["cause"];
  }
  return textos;
}

/**
 * Devolve o erro sem nenhuma URL. Se nada na cadeia de causas tem URL, devolve o próprio erro.
 * Senão, refaz a cadeia só com as mensagens (escondidas), sem os objetos do viem, que guardam a
 * URL em vários campos.
 */
export function erroSemUrls(erro: unknown, urls: readonly (string | undefined)[] = []): unknown {
  const textos = textosDoErro(erro);
  const temUrl = textos.some((t) => ocultarUrls(t, urls) !== t);
  if (!temUrl) return erro;
  const mensagens: { nome: string; mensagem: string }[] = [];
  for (let e: unknown = erro, i = 0; typeof e === "object" && e !== null && i < 8; i++) {
    const o = e as { name?: unknown; message?: unknown; cause?: unknown };
    mensagens.push({ nome: typeof o.name === "string" ? o.name : "Error", mensagem: ocultarUrls(typeof o.message === "string" ? o.message : String(e), urls) });
    e = o.cause;
  }
  if (mensagens.length === 0) return new Error(ocultarUrls(String(erro), urls));
  let cadeia: Error | undefined;
  for (const { nome, mensagem } of mensagens.reverse()) {
    const novo: Error = cadeia === undefined ? new Error(mensagem) : new Error(mensagem, { cause: cadeia });
    novo.name = nome;
    cadeia = novo;
  }
  return cadeia!;
}

/** Um RPC sozinho, sem reserva: recibo, transação e vez (nonce) lidos todos do mesmo nó. */
export type No = { nome: "principal" | "reserva"; publico: PublicClient };

export type Rede = {
  publico: PublicClient;
  /**
   * Cada RPC separado, o principal primeiro. Para decidir um CONFLITO, recibo, transação e vez
   * precisam vir do MESMO nó: com o `fallback`, cada leitura pode cair num nó diferente.
   */
  nos: readonly No[];
  chainId: number;
  /** Rede local do Anvil: dá para desligar a mineração automática e pôr várias transações no mesmo bloco. */
  local: boolean;
  teste: TestClient | null;
  /** Intervalo entre consultas de recibo. */
  intervaloMs: number;
  /** Quanto esperar uma transação entrar em bloco antes de desistir (o estado fica salvo). */
  esperaMaximaMs: number;
};

const dormir = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

export type OpcoesDeRetentativa = {
  /** Total de tentativas, contando a primeira. Padrão: 5. */
  tentativas?: number;
  /** Espera antes da segunda tentativa; dobra a cada nova. Padrão: 500 ms. */
  esperaMs?: number;
  /** Para a mensagem de erro: o que se tentava fazer. */
  oQue?: string;
  /** Erro que não melhora insistindo (ex.: a chamada foi recusada pelo contrato). */
  definitivo?: (erro: unknown) => boolean;
};

/** Repete uma leitura que falhou. Depois do limite, lança erro com a última falha em `cause`. */
export async function comRetentativa<T>(fn: () => Promise<T>, opcoes: OpcoesDeRetentativa = {}): Promise<T> {
  const tentativas = Math.max(1, opcoes.tentativas ?? 5);
  let espera = opcoes.esperaMs ?? 500;
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (erro) {
      if (opcoes.definitivo?.(erro)) throw erro;
      if (i >= tentativas) {
        throw new Error(`não foi possível ${opcoes.oQue ?? "consultar a rede"} depois de ${tentativas} tentativas`, { cause: erro });
      }
      await dormir(espera);
      espera *= 2;
    }
  }
}

const HEX = /^0x([0-9a-fA-F]{2})*$/;

/**
 * Dados da recusa (o seletor do erro e os argumentos) guardados dentro de um erro do viem.
 * O viem embrulha o erro do RPC em várias camadas (`cause`), e alguns RPCs põem os dados em `data.data`.
 * `null`: o erro não é uma recusa do contrato (rede fora do ar, tempo esgotado).
 */
export function dadosDoRevert(erro: unknown): Hex | null {
  const vistos = new Set<unknown>();
  const fila: unknown[] = [erro];
  while (fila.length > 0 && vistos.size < 32) {
    const e = fila.shift();
    if (typeof e !== "object" || e === null || vistos.has(e)) continue;
    vistos.add(e);
    const o = e as { data?: unknown; cause?: unknown };
    if (typeof o.data === "string" && o.data.length >= 10 && HEX.test(o.data)) return o.data as Hex;
    fila.push(o.data, o.cause);
  }
  return null;
}

/**
 * Abre a conexão e confere que CADA RPC da lista (o principal e a reserva) está na rede esperada,
 * perguntando a cada um sozinho: com o `fallback`, só o primeiro que responde seria conferido, e uma
 * reserva na rede errada (a Base Sepolia, por exemplo, com a mesma frase) só apareceria quando o
 * principal falhasse, no meio do setup. RPC que não responde ao chainId também para tudo.
 * `cacheTime: 0`: o viem guarda o número do bloco por 4 segundos, e o setup lê logo depois de escrever.
 */
export async function abrirRede(e: {
  url: string;
  urlReserva?: string | undefined;
  chainIdEsperado: number;
  intervaloMs?: number | undefined;
  esperaMaximaMs?: number | undefined;
}): Promise<Rede> {
  const opcoesHttp = { timeout: 30_000, retryCount: 3 };
  const transporte =
    e.urlReserva === undefined ? http(e.url, opcoesHttp) : fallback([http(e.url, opcoesHttp), http(e.urlReserva, opcoesHttp)]);
  const publico = createPublicClient({ transport: transporte, cacheTime: 0 });
  const nos: No[] = [{ nome: "principal", publico: createPublicClient({ transport: http(e.url, opcoesHttp), cacheTime: 0 }) }];
  if (e.urlReserva !== undefined) nos.push({ nome: "reserva", publico: createPublicClient({ transport: http(e.urlReserva, opcoesHttp), cacheTime: 0 }) });
  for (const no of nos) {
    let chainId: number;
    try {
      chainId = await comRetentativa(() => no.publico.getChainId(), { oQue: `consultar o chainId do RPC ${no.nome}` });
    } catch (erro) {
      throw new Error(
        `o RPC ${no.nome} não respondeu ao chainId. Todos os RPCs da lista (o principal e a reserva) precisam responder e estar na rede ` +
          `${e.chainIdEsperado} antes de qualquer envio. Espere ele voltar${no.nome === "reserva" ? ", ou tire a reserva da configuração" : ""}. Nada foi enviado.`,
        { cause: erro },
      );
    }
    if (chainId !== e.chainIdEsperado) {
      throw new Error(
        `o RPC está na rede ${chainId} (${nomeDaRede(chainId)}, RPC ${no.nome}), e a configuração (CHAIN_ID) pede a rede ${e.chainIdEsperado} ` +
          `(${nomeDaRede(e.chainIdEsperado)}). Confira a URL do RPC ${no.nome}. Nada foi enviado.`,
      );
    }
  }
  const chainId = e.chainIdEsperado;
  const local = chainId === CHAIN_ID_ANVIL;
  return {
    publico,
    nos,
    chainId,
    local,
    teste: local ? createTestClient({ mode: "anvil", transport: http(e.url, opcoesHttp) }) : null,
    intervaloMs: e.intervaloMs ?? (local ? 50 : 3000),
    esperaMaximaMs: e.esperaMaximaMs ?? (local ? 30_000 : 300_000),
  };
}

/** Rede pública (Sepolia, Base Sepolia): nem o Anvil, nem a rede local 1337. */
export const ehRedePublica = (chainId: number): boolean => chainId !== CHAIN_ID_ANVIL && chainId !== 1337;

/** A mesma URL escrita de outro jeito (espaços, barra no fim, maiúsculas no servidor) conta como a mesma. */
export function mesmaUrl(a: string, b: string): boolean {
  const normalizar = (u: string) => {
    const t = u.trim();
    try {
      const x = new URL(t);
      return `${x.protocol}//${x.username}:${x.password}@${x.host.toLowerCase()}${x.pathname.replace(/\/+$/, "")}${x.search}`;
    } catch {
      return t.replace(/\/+$/, "");
    }
  };
  return normalizar(a) === normalizar(b);
}
