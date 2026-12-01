// Fonte de dados da tela /cota: a ÚNICA porta por onde os dados entram.
//
// Hoje: o cache de desenvolvimento do Murilo (web/public/dev/cache.json), FICTÍCIO.
// Depois (ADR 0026): o cache.json do indexador como base do histórico, mais a leitura ao vivo
// só dos blocos depois do `blocoFinal` dele. Quando isso chegar, muda esta fonte; a tela não muda.
import type { Cache, Endereco } from "@hacklab/nucleo";
import type { DadosDaCota, Papeis } from "./extrato";

/** Carteira de exemplo: a `chave` escolhe o rótulo no catálogo (extrato.busca.exemplo.<chave>). */
export type Exemplo = { chave: string; carteira: Endereco };

export type FonteDaCota = {
  lerCache: () => Promise<unknown>;
  exemplos: Exemplo[];
};

export type ErroDaFonte = "FONTE_INDISPONIVEL" | "REDE_ERRADA" | "DADOS_INVALIDOS";

export type Carga = { ok: true; dados: DadosDaCota; exemplos: Exemplo[] } | { ok: false; erro: ErroDaFonte };

/** Rede da demo (seção 11.1). Trocar de rede é trocar esta variável, sem mexer no código. */
export const CHAIN_ID_ESPERADO = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 11155111);

/** Dados de desenvolvimento. Os exemplos são as carteiras do cache do Murilo. */
export const fonteDeDesenvolvimento: FonteDaCota = {
  lerCache: async () => (await import("../../../public/dev/cache.json")).default,
  exemplos: [
    { chave: "aportes", carteira: "0xe4973a901a68aa4b2332f4a66b9d16e043291743" },
    { chave: "bloqueio", carteira: "0x5013cc4fd88f9e3d2a8a2fb05aa2b55dbc88a52d" },
    { chave: "atencao", carteira: "0xe9b1df7b47484276cb6a59fc061603aa5754ef19" },
    { chave: "zerada", carteira: "0xd0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0" },
    // Nunca aparece no cache: mostra a resposta "sem movimentação", que não é erro nem zero.
    { chave: "nova", carteira: "0x7a3f00000000000000000000000000000c0091ce" },
  ],
};

const objeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** Confere o formato do cache (seção 6.2) por cima, antes de a tela confiar nele. */
function pareceCache(x: unknown): x is Cache {
  if (!objeto(x) || !objeto(x["rede"])) return false;
  const rede = x["rede"];
  return (
    typeof rede["chainId"] === "number" &&
    typeof rede["explorador"] === "string" &&
    typeof x["blocoFinal"] === "number" &&
    typeof x["decimals"] === "number" &&
    typeof x["geradoEm"] === "string" &&
    Array.isArray(x["eventos"]) &&
    objeto(x["carteiras"]) &&
    objeto(x["valores"]) &&
    Array.isArray(x["tentativasRecusadas"]) &&
    Array.isArray(x["anomalias"])
  );
}

/** Papéis, se o cache trouxer (campo proposto `papeis`); senão `null`, e a tela diz que não sabe. */
function lerPapeis(x: unknown): Papeis | null {
  if (!objeto(x)) return null;
  const lista = (v: unknown) =>
    Array.isArray(v) && v.every((e) => typeof e === "string" && /^0x[0-9a-fA-F]{40}$/.test(e))
      ? (v.map((e) => e.toLowerCase()) as Endereco[])
      : null;
  const admin = lista(x["ADMIN"]);
  const emissor = lista(x["EMISSOR"]);
  const compliance = lista(x["COMPLIANCE"]);
  return admin && emissor && compliance ? { ADMIN: admin, EMISSOR: emissor, COMPLIANCE: compliance } : null;
}

/** Lê a fonte e confere rede e formato. Falha de leitura é erro: nunca vira extrato vazio. */
export async function carregarDados(
  fonte: FonteDaCota = fonteDeDesenvolvimento,
  chainIdEsperado: number = CHAIN_ID_ESPERADO,
): Promise<Carga> {
  let bruto: unknown;
  try {
    bruto = await fonte.lerCache();
  } catch {
    return { ok: false, erro: "FONTE_INDISPONIVEL" };
  }
  if (!pareceCache(bruto)) return { ok: false, erro: "DADOS_INVALIDOS" };
  if (bruto.rede.chainId !== chainIdEsperado) return { ok: false, erro: "REDE_ERRADA" };

  return {
    ok: true,
    dados: {
      cache: bruto,
      origem: { tipo: "COPIA", geradoEm: bruto.geradoEm },
      // O indexador só grava blocos já finalizados (ADR 0026): tudo no cache está confirmado.
      blocoSeguro: bruto.blocoFinal,
      papeis: lerPapeis((bruto as Record<string, unknown>)["papeis"]),
    },
    exemplos: fonte.exemplos,
  };
}

/**
 * Só em desenvolvimento: `?simular=fonte-fora` ou `?simular=rede-errada` mostram as telas de erro
 * sem derrubar nada de verdade. Em produção a página nunca chama isto.
 */
export function fonteSimulada(simular: string | null, base: FonteDaCota = fonteDeDesenvolvimento): FonteDaCota {
  if (simular === "fonte-fora") {
    return { ...base, lerCache: () => Promise.reject(new Error("falha simulada")) };
  }
  if (simular === "rede-errada") {
    return {
      ...base,
      lerCache: async () => {
        const cache = (await base.lerCache()) as Cache;
        return { ...cache, rede: { ...cache.rede, chainId: 1 } };
      },
    };
  }
  return base;
}
