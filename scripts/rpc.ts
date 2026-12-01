// Transporte HTTP dos comandos que leem a rede em lotes: indexador, snapshot e auditar-raiz.
//
// RPC público limita rajadas. O thirdweb (o RPC de reserva), medido em 01/12, recusa com HTTP 429 depois de
// umas 36 chamadas em 3,5 s, manda "Retry-After: 0" e volta a responder cerca de 1,2 s depois. O viem lê esse
// 0 como "tente já" e gasta as 3 tentativas dele na mesma hora: o indexador só com o thirdweb falhou 2 de 2
// vezes, e a releitura do snapshot não leu 7 de 35 saldos.
//
// Aqui a espera acontece antes de a resposta voltar ao viem, e só para o 429: 0,5 s, 1 s, 2 s, 4 s e 8 s
// (15,5 s no total, dentro dos 30 s de tempo-limite de cada chamada). Um Retry-After maior que a espera da
// vez manda, até 8 s. Depois disso, a recusa volta ao viem, que decide como sempre. Os outros erros (rede
// fora do ar, 5xx, tempo esgotado) não mudam: um RPC caído continua caindo rápido para o de reserva.
import { BaseError, ContractFunctionRevertedError, http, type HttpTransport } from "viem";

type Fetch = (entrada: string | URL | Request, init?: RequestInit) => Promise<Response>;

export type OpcoesDeEspera = {
  /** Quantas vezes esperar e repetir depois de um 429. Padrão: 5. */
  tentativas?: number;
  /** A primeira espera; dobra a cada vez. Padrão: 500 ms. */
  esperaInicialMs?: number;
  /** Teto de cada espera, mesmo com Retry-After maior. Padrão: 8 s. */
  esperaMaximaMs?: number;
  /** Para os testes: como esperar e qual fetch usar. */
  esperar?: (ms: number) => Promise<void>;
  fetchBase?: Fetch;
};

function segundosPedidos(retryAfter: string | null): number {
  if (retryAfter === null || !/^\d+$/.test(retryAfter.trim())) return 0;
  return Number(retryAfter.trim()) * 1000;
}

/** Um fetch que, diante de um 429, espera e repete o mesmo pedido. Qualquer outra resposta volta na hora. */
export function fetchQueEsperaOLimite(opcoes: OpcoesDeEspera = {}): Fetch {
  const tentativas = opcoes.tentativas ?? 5;
  const inicial = opcoes.esperaInicialMs ?? 500;
  const teto = opcoes.esperaMaximaMs ?? 8_000;
  const esperar = opcoes.esperar ?? ((ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)));
  const base: Fetch = opcoes.fetchBase ?? ((entrada, init) => fetch(entrada, init));
  return async (entrada, init) => {
    for (let vez = 0; ; vez++) {
      const resposta = await base(entrada, init);
      if (resposta.status !== 429 || vez >= tentativas || init?.signal?.aborted) return resposta;
      await resposta.body?.cancel().catch(() => undefined);
      await esperar(Math.min(teto, Math.max(inicial * 2 ** vez, segundosPedidos(resposta.headers.get("retry-after")))));
    }
  };
}

/** O transporte dos comandos: tempo-limite de 30 s por chamada e espera no 429. */
export function transporteDosComandos(url: string, opcoes: OpcoesDeEspera & { timeout?: number } = {}): HttpTransport {
  const { timeout = 30_000, ...espera } = opcoes;
  return http(url, { timeout, fetchFn: fetchQueEsperaOLimite(espera) });
}

/**
 * O nome da recusa do contrato, com os argumentos (por exemplo `RaizJaPublicada(1)`), procurado em toda a
 * cadeia de causas do erro do viem. Sem o erro na ABI usada, sai ao menos o seletor (`0x6bc26213`).
 * Erro que não é recusa do contrato (rede fora do ar, tempo esgotado) não tem nome: `undefined`.
 */
export function nomeDaRecusa(erro: unknown): string | undefined {
  if (!(erro instanceof BaseError)) return undefined;
  const recusa = erro.walk((e) => e instanceof ContractFunctionRevertedError);
  if (!(recusa instanceof ContractFunctionRevertedError)) return undefined;
  if (recusa.data?.errorName) {
    const args = (recusa.data.args ?? []).map((a) => (typeof a === "bigint" ? a.toString() : String(a)));
    return `${recusa.data.errorName}(${args.join(", ")})`;
  }
  return recusa.signature ?? recusa.reason ?? undefined;
}
