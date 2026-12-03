// Fonte de dados da tela /cota: a ÚNICA porta por onde os dados entram.
//
// Desenvolvimento: o cache do Murilo (web/public/dev/cache.json), FICTÍCIO.
// Produção: o cache.json do indexador (web/public/cache.json). Enquanto ele não existe, o arquivo
// é um marcador `{ "semDados": true }` e a tela diz "dados indisponíveis": nunca dado fictício.
// Depois (ADR 0026): o cache.json do indexador como base do histórico, mais a leitura ao vivo
// só dos blocos depois do `blocoFinal` dele. Quando isso chegar, muda esta fonte; a tela não muda.
import type { Cache, Endereco } from "@hacklab/nucleo";
import exemplosPublicados from "../../../public/exemplos.json";
import type { DadosDaCota, Papeis } from "./extrato";

/** Carteira de exemplo: a `chave` escolhe o rótulo no catálogo (extrato.busca.exemplo.<chave>). */
export type Exemplo = { chave: string; carteira: Endereco };

export type FonteDaCota = {
  lerCache: () => Promise<unknown>;
  exemplos: Exemplo[];
  /**
   * Dados FICTÍCIOS (o cache de desenvolvimento): os contratos e as transações não existem na
   * rede, então a tela não monta nenhum link para o explorador (revisão de 01/12).
   */
  ficticia?: boolean;
};

export type ErroDaFonte = "FONTE_INDISPONIVEL" | "REDE_ERRADA" | "DADOS_INVALIDOS" | "SEM_DADOS";

export type Carga = { ok: true; dados: DadosDaCota; exemplos: Exemplo[] } | { ok: false; erro: ErroDaFonte };

/** Rede local do Anvil: a única em que o cache pode vir sem explorador. */
export const CHAIN_ID_LOCAL = 31337;

/** Rede da demo (seção 11.1). Trocar de rede é trocar esta variável, sem mexer no código. */
export const CHAIN_ID_ESPERADO = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 11155111);

/** Dados de desenvolvimento. Os exemplos são as carteiras do cache do Murilo. */
export const fonteDeDesenvolvimento: FonteDaCota = {
  ficticia: true,
  lerCache: async () => (await import("../../../public/dev/cache.json")).default,
  exemplos: [
    { chave: "aportes", carteira: "0xe4973a901a68aa4b2332f4a66b9d16e043291743" },
    { chave: "bloqueio", carteira: "0x5013cc4fd88f9e3d2a8a2fb05aa2b55dbc88a52d" },
    { chave: "atencao", carteira: "0xe9b1df7b47484276cb6a59fc061603aa5754ef19" },
    { chave: "zerada", carteira: "0xd0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0" },
    // Nunca aparece no cache: mostra a resposta "sem movimentação", que não é erro nem zero.
    { chave: "sem-movimentacao", carteira: "0x7a3f00000000000000000000000000000c0091ce" },
  ],
};

/** Rótulos do exemplos.json do script de setup que a tela /cota mostra, na ordem da tela. */
export const ROTULOS_DA_COTA = ["aportes", "bloqueio", "atencao", "zerada", "sem-movimentacao", "acima-de-1-milhao"] as const;

/**
 * Lê o exemplos.json do script de setup (mesmo formato de web/public/dev/exemplos.json:
 * `{ exemplos: [{ rotulo, carteira, segredo, saldo }] }`). Fica só com os rótulos da tela,
 * na ordem da tela, uma vez cada carteira. Arquivo fora do formato vira lista vazia.
 * O `segredo` nunca é lido aqui: é do /provar.
 */
export function exemplosDoSetup(arquivo: unknown): Exemplo[] {
  if (!objeto(arquivo) || !Array.isArray(arquivo["exemplos"])) return [];
  const porRotulo = new Map<string, Endereco>();
  for (const e of arquivo["exemplos"]) {
    if (!objeto(e) || typeof e["rotulo"] !== "string" || typeof e["carteira"] !== "string") continue;
    if (!/^0x[0-9a-fA-F]{40}$/.test(e["carteira"]) || porRotulo.has(e["rotulo"])) continue;
    porRotulo.set(e["rotulo"], e["carteira"].toLowerCase() as Endereco);
  }
  const vistas = new Set<string>();
  const lista: Exemplo[] = [];
  for (const chave of ROTULOS_DA_COTA) {
    const carteira = porRotulo.get(chave);
    if (carteira === undefined || vistas.has(carteira)) continue;
    vistas.add(carteira);
    lista.push({ chave, carteira });
  }
  return lista;
}



/** O cache fictício só vale em desenvolvimento, ou com NEXT_PUBLIC_DADOS_DEV=1 (ex.: prévia de tela). */
export function escolherFonte(env: { NODE_ENV?: string; NEXT_PUBLIC_DADOS_DEV?: string }): FonteDaCota {
  return env.NODE_ENV === "development" || env.NEXT_PUBLIC_DADOS_DEV === "1" ? fonteDeDesenvolvimento : fonteDeProducao;
}

const objeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** Confere o formato do cache (seção 6.2) por cima, antes de a tela confiar nele. */
function pareceCache(x: unknown): x is Cache {
  if (!objeto(x) || !objeto(x["rede"])) return false;
  const rede = x["rede"];
  const contratos = x["contratos"];
  return (
    typeof rede["chainId"] === "number" &&
    // Vira link em toda frase: só https, nunca javascript: ou http.
    typeof rede["explorador"] === "string" &&
    // O explorador vira link em toda frase: só https. Vazio só na rede local do Anvil, que não
    // tem explorador; aí a tela esconde os links (nem link quebrado, nem link inventado).
    (/^https:\/\/[^\s"'<>]+$/.test(rede["explorador"]) || (rede["explorador"] === "" && rede["chainId"] === CHAIN_ID_LOCAL)) &&
    objeto(contratos) &&
    typeof contratos["cotaToken"] === "string" &&
    /^0x[0-9a-fA-F]{40}$/.test(contratos["cotaToken"]) &&
    typeof x["blocoFinal"] === "number" &&
    Number.isInteger(x["decimals"]) &&
    (x["decimals"] as number) >= 0 &&
    (x["decimals"] as number) <= 36 &&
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
  if (objeto(bruto) && bruto["semDados"] === true) return { ok: false, erro: "SEM_DADOS" };
  if (!pareceCache(bruto)) return { ok: false, erro: "DADOS_INVALIDOS" };
  if (bruto.rede.chainId !== chainIdEsperado) return { ok: false, erro: "REDE_ERRADA" };

  // Dados fictícios: sem explorador, como na rede local. Assim nenhum atalho (NoRegistro, "Ver
  // registro original", papéis, cópia) abre o explorador com um endereço ou transação inventados.
  const cache: Cache = fonte.ficticia === true ? { ...bruto, rede: { ...bruto.rede, explorador: "" } } : bruto;

  return {
    ok: true,
    dados: {
      cache,
      origem: { tipo: "COPIA", geradoEm: bruto.geradoEm },
      // O indexador só grava blocos já finalizados (ADR 0026): tudo no cache está confirmado.
      blocoSeguro: bruto.blocoFinal,
      papeis: lerPapeis((bruto as Record<string, unknown>)["papeis"]),
    },
    exemplos: fonte.exemplos,
  };
}

export type Simulacao = "fonte-fora" | "rede-errada";

/**
 * `?simular=fonte-fora` ou `?simular=rede-errada` mostram as telas de erro sem derrubar nada de
 * verdade. Vale também na demo publicada (auditoria de 02/12): sem isto, quem avalia não tem como
 * ver as mensagens de "rede errada" e "registro fora do ar" que o guia do D-5 manda testar. A tela
 * diz que é uma simulação. Qualquer outro valor é ignorado.
 */
export function lerSimulacao(valor: unknown): Simulacao | null {
  return valor === "fonte-fora" || valor === "rede-errada" ? valor : null;
}

export function fonteSimulada(simular: string | null, base: FonteDaCota): FonteDaCota {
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

/**
 * Produção: o cache gravado pelo indexador e as carteiras de exemplo do script de setup
 * (web/public/exemplos.json, o mesmo arquivo que o /provar lê). Os dois nascem como marcadores.
 */
export const fonteDeProducao: FonteDaCota = {
  lerCache: async () => (await import("../../../public/cache.json")).default,
  exemplos: exemplosDoSetup(exemplosPublicados),
};
