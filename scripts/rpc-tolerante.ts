// Transporte de LEITURA para os comandos que rodam contra RPC público (snapshot): cada pedido tenta
// os RPCs em ordem (principal, depois reserva) e, se todos falharem, espera e tenta de novo, com
// espera dobrando a cada rodada. Motivo (01/12, Sepolia): no meio de um lote de 35 leituras, o
// publicnode devolveu "nó sem o estado do bloco" (-32000) e o thirdweb recusou por limite de
// chamadas; o viem não repete o primeiro e repete o segundo só 3 vezes em menos de 1 s.
// Recusa do contrato ("execution reverted") não se repete: a resposta seria a mesma.
// Falhou em tudo: o erro sobe. Nunca vira resposta vazia nem zero.
// Cada RPC é conferido antes do primeiro uso: o `eth_chainId` dele precisa ser o da rede esperada.
// RPC de outra rede é descartado (revisão de 01/12: a reserva não era conferida, e um getBlock vindo
// dela daria a data errada no ValorCota, que não se corrige). Se nenhum sobrar, o erro diz por quê.
// Para ENVIAR transação, use um transporte comum de um RPC só (e confira a rede dele à parte).
import { custom, http, type Transport } from "viem";
import { fetchQueEsperaOLimite } from "./rpc";

export type OpcoesDoTransporte = {
  /** Rodadas por todos os RPCs (padrão 6). */
  tentativas?: number;
  /** Espera antes da segunda rodada; dobra a cada rodada (padrão 500 ms: 0,5 + 1 + 2 + 4 + 8 s). */
  esperaMs?: number;
  /** Tempo máximo de cada chamada (padrão 30 s). */
  timeout?: number;
  /** Espera no HTTP 429, dentro de cada RPC (padrão: a de scripts/rpc.ts). */
  esperaNoLimite?: Parameters<typeof fetchQueEsperaOLimite>[0];
  /** Onde avisar que um RPC foi descartado por estar em outra rede (padrão: console.warn). */
  avisar?: (texto: string) => void;
};

/** Situação de cada RPC: ainda não conferido, conferindo agora, na rede certa, ou de outra rede. */
type Conferencia = { estado: "nova" } | { estado: "conferindo"; promessa: Promise<void> } | { estado: "certa" } | { estado: "outra"; rede: number };

export function transporteTolerante(urls: readonly string[], chainIdEsperado: number, o: OpcoesDoTransporte = {}): Transport {
  const validas = urls.map((u) => u.trim()).filter((u) => u !== "");
  if (validas.length === 0) throw new Error("é preciso pelo menos um RPC");
  for (const u of validas) {
    if (!/^https?:\/\//i.test(u)) throw new Error("os RPCs precisam ser endereços http(s)");
  }
  if (!Number.isSafeInteger(chainIdEsperado) || chainIdEsperado <= 0) throw new Error("a rede esperada (chainId) precisa ser um inteiro maior que zero");
  const avisar = o.avisar ?? ((texto: string) => console.warn(texto));
  const tentativas = Math.max(1, o.tentativas ?? 6);
  const esperaMs = Math.max(0, o.esperaMs ?? 500);
  // Cada RPC já espera sozinho quando recusa por limite (HTTP 429, scripts/rpc.ts); aqui entram os outros
  // erros passageiros e a troca para a reserva.
  const fontes = validas.map((url) => ({
    url,
    cliente: http(url, { timeout: o.timeout ?? 30_000, retryCount: 0, fetchFn: fetchQueEsperaOLimite(o.esperaNoLimite) })({ retryCount: 0 }),
    conferencia: { estado: "nova" } as Conferencia,
  }));

  /**
   * Confere a rede do RPC uma vez só (pedidos ao mesmo tempo esperam a mesma pergunta). Falha ao
   * perguntar é passageira: sobe como erro, e a próxima tentativa pergunta de novo.
   */
  async function conferir(fonte: (typeof fontes)[number]): Promise<void> {
    if (fonte.conferencia.estado === "certa" || fonte.conferencia.estado === "outra") return;
    if (fonte.conferencia.estado === "conferindo") return fonte.conferencia.promessa;
    const promessa = (async () => {
      try {
        const resposta = await fonte.cliente.request({ method: "eth_chainId" });
        const rede = Number(BigInt(resposta as string));
        if (rede === chainIdEsperado) {
          fonte.conferencia = { estado: "certa" };
        } else {
          fonte.conferencia = { estado: "outra", rede };
          avisar(`RPC ${servidorDe(fonte.url)} descartado: está na rede ${rede}, e a esperada é a ${chainIdEsperado}`);
        }
      } catch (erro) {
        fonte.conferencia = { estado: "nova" };
        throw erro;
      }
    })();
    fonte.conferencia = { estado: "conferindo", promessa };
    return promessa;
  }

  function nenhumaNaRede(): Error | null {
    if (!fontes.every((f) => f.conferencia.estado === "outra")) return null;
    const redes = fontes.map((f) => `${servidorDe(f.url)} está na rede ${(f.conferencia as { rede: number }).rede}`).join("; ");
    return new Error(`nenhum RPC está na rede ${chainIdEsperado}: ${redes}. Confira CHAIN_ID e os endereços dos RPCs`);
  }

  return custom(
    {
      async request(args) {
        let ultimo: unknown;
        for (let rodada = 0; rodada < tentativas; rodada++) {
          if (rodada > 0) await new Promise((r) => setTimeout(r, esperaMs * 2 ** (rodada - 1)));
          for (const fonte of fontes) {
            try {
              await conferir(fonte);
              if (fonte.conferencia.estado === "outra") continue;
              return await fonte.cliente.request(args);
            } catch (erro) {
              if (recusaDoContrato(erro)) throw semUrl(erro, validas);
              ultimo = erro;
            }
          }
          const semNenhuma = nenhumaNaRede();
          if (semNenhuma) throw semNenhuma;
        }
        const semNenhuma = nenhumaNaRede();
        if (semNenhuma) throw semNenhuma;
        // Algum RPC foi descartado e os outros falharam: o erro diz isso também.
        const descartados = fontes.filter((f) => f.conferencia.estado === "outra");
        const erro = semUrl(ultimo, validas);
        if (descartados.length > 0) {
          erro.message += ` (descartado por estar em outra rede: ${descartados.map((f) => `${servidorDe(f.url)}, rede ${(f.conferencia as { rede: number }).rede}; a esperada é a ${chainIdEsperado}`).join(" | ")})`;
        }
        throw erro;
      },
    },
    { retryCount: 0 },
  );
}

/** A chamada chegou ao contrato e ele recusou: outra tentativa dá a mesma resposta. */
function recusaDoContrato(erro: unknown): boolean {
  const texto = textoDoErro(erro);
  return /execution reverted|revert/i.test(texto) || codigoDoErro(erro) === 3;
}

function codigoDoErro(erro: unknown): number | undefined {
  let atual: unknown = erro;
  for (let i = 0; i < 6 && atual && typeof atual === "object"; i++) {
    const c = (atual as { code?: unknown }).code;
    if (typeof c === "number") return c;
    atual = (atual as { cause?: unknown }).cause;
  }
  return undefined;
}

function textoDoErro(erro: unknown): string {
  const partes: string[] = [];
  let atual: unknown = erro;
  for (let i = 0; i < 6 && atual; i++) {
    partes.push(String((atual as { message?: unknown }).message ?? atual));
    atual = (atual as { cause?: unknown }).cause;
  }
  return partes.join(" | ");
}

function servidorDe(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "RPC";
  }
}

/** O viem põe a URL inteira na mensagem; ela pode levar chave de API. Fica só o servidor. */
function semUrl(erro: unknown, urls: readonly string[]): Error {
  const base = erro instanceof Error ? erro : new Error(String(erro));
  let texto = textoDoErro(base);
  for (const u of urls) {
    let servidor = "RPC";
    try {
      servidor = new URL(u).host;
    } catch {
      /* fica "RPC" */
    }
    texto = texto.split(u).join(servidor);
  }
  texto = texto.replace(/https?:\/\/[^\s"'|]+/g, (m) => {
    try {
      return new URL(m).host;
    } catch {
      return "RPC";
    }
  });
  const limpo = new Error(texto);
  (limpo as { code?: number }).code = codigoDoErro(base);
  // Os dados da recusa (seletor e argumentos do erro do contrato): sem eles o viem não decodifica a
  // recusa, e a mensagem sai só com o seletor, sem o nome (visto no teste do snapshot com a raiz a caminho).
  const dados = dadosDoErro(base);
  if (dados !== undefined) (limpo as { data?: unknown }).data = dados;
  return limpo;
}

function dadosDoErro(erro: unknown): unknown {
  let atual: unknown = erro;
  for (let i = 0; i < 6 && atual && typeof atual === "object"; i++) {
    const d = (atual as { data?: unknown }).data;
    if (typeof d === "string" && /^0x[0-9a-fA-F]*$/.test(d)) return d;
    atual = (atual as { cause?: unknown }).cause;
  }
  return undefined;
}
