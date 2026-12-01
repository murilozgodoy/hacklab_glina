// Apoio de rede do setup: cliente de leitura, insistência em leitura que falha e leitura dos
// dados de uma recusa. RPC público falha com frequência (ADR 0026): toda leitura passa por aqui.
import { createPublicClient, createTestClient, fallback, http, type Hex, type PublicClient, type TestClient } from "viem";

export const CHAIN_ID_ANVIL = 31337;

export type Rede = {
  publico: PublicClient;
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
 * Abre a conexão e confere que o RPC está na rede esperada. `cacheTime: 0`: o viem guarda o número
 * do bloco por 4 segundos, e o setup lê logo depois de escrever.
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
  const chainId = await comRetentativa(() => publico.getChainId(), { oQue: "consultar o chainId do RPC" });
  if (chainId !== e.chainIdEsperado) {
    throw new Error(`o RPC está na rede ${chainId}, e a configuração (CHAIN_ID) pede a rede ${e.chainIdEsperado}. Nada foi enviado.`);
  }
  const local = chainId === CHAIN_ID_ANVIL;
  return {
    publico,
    chainId,
    local,
    teste: local ? createTestClient({ mode: "anvil", transport: http(e.url, opcoesHttp) }) : null,
    intervaloMs: e.intervaloMs ?? (local ? 50 : 3000),
    esperaMaximaMs: e.esperaMaximaMs ?? (local ? 30_000 : 300_000),
  };
}
