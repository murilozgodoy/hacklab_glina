// Estado do setup: o arquivo scripts/saida/<chainId>/estado.json, que deixa o script continuar de
// onde parou sem repetir transação já minerada.
//
// Cada passo passa por duas situações:
//   "assinada": a transação foi assinada e gravada AQUI antes de ir para a rede. Se o script cair
//               nesse meio, a próxima execução acha o recibo pelo hash ou reenvia exatamente a mesma
//               transação (mesmo nonce, mesmo hash): nunca existem duas cópias mineradas.
//   "minerada": entrou num bloco. Guarda bloco, hora, status e gás. Nunca mais é enviada.
//
// Um passo pode ter mais de uma transação assinada, todas com a MESMA vez (nonce): quando a taxa-base
// passa do preço máximo assinado, ou quando um passo minerado some da rede, o setup reassina com a
// mesma vez. No máximo uma delas entra em bloco; o recibo de qualquer uma vale (hashesAnteriores).
//
// O arquivo não guarda segredo: nem chave, nem frase, nem segredo de cadeado. A transação assinada
// que fica aqui até ser minerada é a mesma que vai a público na rede. A semente entra só pela
// impressão (um hash), na assinatura do plano.
import { existsSync, readFileSync } from "node:fs";
import type { Endereco, TentativaRecusada } from "@hacklab/nucleo";
import type { Hex } from "viem";
import { gravarAtomico } from "./arquivos";

/** "qualquer": os dois resultados são aceitos (registro de cadeado, que pode perder a corrida pela impressão). */
export type Esperado = "success" | "reverted" | "qualquer";

export type RegistroDePasso = {
  situacao: "assinada" | "minerada";
  de: Endereco;
  nonce: number;
  /** A transação deste passo: a minerada, ou a última assinada. */
  hash: Hex;
  /** Outras transações do passo, com a mesma vez (nonce). Se uma delas entrar em bloco, o passo está feito. */
  hashesAnteriores?: Hex[];
  /** Transação assinada, em hexadecimal. Só existe enquanto a situação é "assinada". */
  bruta?: Hex;
  /**
   * Situação "assinada" sem `bruta`: o passo foi minerado, mas sumiu da rede (bloco descartado).
   * Na próxima vez é assinado de novo, com a MESMA vez (nonce): nunca há duas cópias mineradas.
   */
  reassinar?: true;
  /** Limite de gás, preço máximo e gorjeta assinados (wei, em texto). */
  gas?: string;
  precoMaximo?: string;
  gorjeta?: string;
  esperado: Esperado;
  bloco?: number;
  timestamp?: number;
  status?: "success" | "reverted";
  gasUsado?: string;
  precoDoGas?: string;
  /** Endereço do contrato criado, nos passos de publicação. */
  contrato?: Endereco;
  /** Motivo da recusa (nome do erro do contrato, ou SEM_GAS), conferido logo depois do recibo. */
  recusa?: string;
};

export type Recibo = {
  /** Qual das transações do passo entrou em bloco. Sem ele, a do campo `hash`. */
  hash?: Hex;
  bloco: number;
  timestamp: number;
  status: "success" | "reverted";
  gasUsado: string;
  precoDoGas: string;
  contrato?: Endereco;
};

export type CadeadoNoEstado = {
  /** Número da tentativa cujo segredo está valendo (ver segredos.ts). */
  tentativa: number;
  /** Impressão registrada no contrato. É pública. */
  impressao: string;
  trocou: boolean;
};

/** As partes da assinatura do plano, para a mensagem dizer o que mudou. São hashes: nenhuma revela nada. */
export type PartesDaAssinatura = { cenario: string; rede: string; contratos: string; semente: string };

const NOMES_DAS_PARTES: Record<keyof PartesDaAssinatura, string> = {
  cenario: "o cenário (SETUP_MNEMONIC, SETUP_N_CARTEIRAS, a carteira que publica ou o próprio plano no código)",
  rede: "a rede",
  contratos: "o código compilado dos contratos (forge build de outra versão)",
  semente: "a semente dos segredos (SETUP_SEGREDO_SEMENTE)",
};

export type Estado = {
  versao: 1;
  chainId: number;
  assinaturaDoPlano: string;
  partes?: PartesDaAssinatura;
  /**
   * Quantas transações a carteira que publica já tinha na rede quando este estado nasceu (um deploy
   * de teste, por exemplo). A trava de vez (nonce) conta a partir daqui.
   */
  nonceInicialDoAdmin?: number;
  passos: Record<string, RegistroDePasso>;
  /** Por id do passo, no formato da seção 6.2. */
  tentativasRecusadas: Record<string, TentativaRecusada>;
  /** Por endereço da carteira. */
  cadeados: Record<string, CadeadoNoEstado>;
};

export class ErroDeEstado extends Error {
  constructor(mensagem: string, opcoes?: { cause?: unknown }) {
    super(mensagem, opcoes);
    this.name = "ErroDeEstado";
  }
}

export function estadoNovo(
  chainId: number,
  assinaturaDoPlano: string,
  extras: { partes?: PartesDaAssinatura; nonceInicialDoAdmin?: number } = {},
): Estado {
  return { versao: 1, chainId, assinaturaDoPlano, ...extras, passos: {}, tentativasRecusadas: {}, cadeados: {} };
}

/** Todas as transações do passo: a atual primeiro. */
export function hashesDoPasso(r: RegistroDePasso): Hex[] {
  return [r.hash, ...(r.hashesAnteriores ?? []).filter((h) => h !== r.hash)];
}

export type Situacao = "novo" | "retomar" | "feito" | "falhou";

/**
 * - "novo": nunca foi assinado.
 * - "retomar": foi assinado, mas não se sabe se entrou em bloco. Procurar o recibo; se não houver, reenviar a MESMA transação.
 * - "feito": minerado com o resultado esperado. Nunca é enviado de novo.
 * - "falhou": minerado com o resultado contrário ao esperado. O script para; alguém precisa olhar.
 */
export function situacaoDoPasso(estado: Estado, id: string): Situacao {
  const r = estado.passos[id];
  if (r === undefined) return "novo";
  if (r.situacao === "assinada") return "retomar";
  return r.esperado === "qualquer" || r.status === r.esperado ? "feito" : "falhou";
}

/** Separa os passos do plano, na ordem dada, pelo que ainda há a fazer com cada um. */
export function oQueFalta(
  ids: readonly string[],
  estado: Estado,
): { feitos: string[]; retomar: string[]; novos: string[]; falharam: string[] } {
  const resultado = { feitos: [] as string[], retomar: [] as string[], novos: [] as string[], falharam: [] as string[] };
  for (const id of ids) {
    const situacao = situacaoDoPasso(estado, id);
    if (situacao === "feito") resultado.feitos.push(id);
    else if (situacao === "retomar") resultado.retomar.push(id);
    else if (situacao === "novo") resultado.novos.push(id);
    else resultado.falharam.push(id);
  }
  return resultado;
}

/** Grava a transação assinada de um passo. Não mexe no estado recebido. */
export function comAssinatura(estado: Estado, id: string, registro: RegistroDePasso): Estado {
  if (estado.passos[id]?.situacao === "minerada") {
    throw new ErroDeEstado(`o passo ${id} já foi minerado e não pode ser assinado de novo`);
  }
  if (registro.situacao !== "assinada" || registro.bruta === undefined) {
    throw new ErroDeEstado(`o passo ${id} precisa ser gravado como "assinada", com a transação assinada`);
  }
  return { ...estado, passos: { ...estado.passos, [id]: { ...registro } } };
}

/** Grava o recibo de um passo assinado. A transação assinada é descartada: não serve mais. */
export function comRecibo(estado: Estado, id: string, recibo: Recibo): Estado {
  const anterior = estado.passos[id];
  if (anterior === undefined) throw new ErroDeEstado(`o passo ${id} não foi assinado: não há onde gravar o recibo`);
  if (anterior.situacao === "minerada") throw new ErroDeEstado(`o passo ${id} já tem recibo gravado`);
  const { bruta: _descartada, reassinar: _r, hashesAnteriores: _h, ...resto } = anterior;
  const { hash: minerada, ...dados } = recibo;
  const todas = hashesDoPasso(anterior);
  if (minerada !== undefined && !todas.includes(minerada)) throw new ErroDeEstado(`o recibo do passo ${id} é de uma transação que não é dele`);
  const hash = minerada ?? anterior.hash;
  const outras = todas.filter((h) => h !== hash);
  return {
    ...estado,
    passos: { ...estado.passos, [id]: { ...resto, hash, ...(outras.length > 0 ? { hashesAnteriores: outras } : {}), situacao: "minerada", ...dados } },
  };
}

/**
 * Troca a transação de um passo ainda não minerado por outra com a MESMA vez (nonce): preço maior,
 * ou o passo sumiu da rede. A anterior fica em `hashesAnteriores`, e o recibo de qualquer uma vale.
 */
export function comReassinatura(
  estado: Estado,
  id: string,
  nova: { hash: Hex; bruta: Hex; gas?: string; precoMaximo?: string; gorjeta?: string },
): Estado {
  const anterior = estado.passos[id];
  if (anterior === undefined || anterior.situacao !== "assinada") {
    throw new ErroDeEstado(`o passo ${id} não está esperando recibo: não há o que reassinar`);
  }
  const { reassinar: _r, bruta: _b, ...resto } = anterior;
  const anteriores = hashesDoPasso(anterior).filter((h) => h !== nova.hash);
  return {
    ...estado,
    passos: { ...estado.passos, [id]: { ...resto, ...nova, hashesAnteriores: anteriores } },
  };
}

/** Passo minerado cujo recibo sumiu da rede: volta a esperar recibo, na mesma vez, para ser reassinado. */
export function comoPerdido(estado: Estado, id: string): Estado {
  const r = estado.passos[id];
  if (r === undefined || r.situacao !== "minerada") throw new ErroDeEstado(`o passo ${id} não está minerado`);
  const registro: RegistroDePasso = {
    situacao: "assinada",
    de: r.de,
    nonce: r.nonce,
    hash: r.hash,
    ...(r.hashesAnteriores !== undefined ? { hashesAnteriores: r.hashesAnteriores } : {}),
    // Limite e preços assinados ficam: a reassinatura sobe o preço a partir deles, para o nó aceitar a troca.
    ...(r.gas !== undefined ? { gas: r.gas } : {}),
    ...(r.precoMaximo !== undefined ? { precoMaximo: r.precoMaximo } : {}),
    ...(r.gorjeta !== undefined ? { gorjeta: r.gorjeta } : {}),
    esperado: r.esperado,
    reassinar: true,
  };
  return { ...estado, passos: { ...estado.passos, [id]: registro } };
}

/**
 * Tira do estado um passo assinado cuja vez (nonce) foi usada por outra transação: ele nunca vai
 * entrar em bloco. O passo volta a ser novo.
 */
export function semRegistro(estado: Estado, id: string): Estado {
  if (estado.passos[id]?.situacao !== "assinada") throw new ErroDeEstado(`o passo ${id} não está esperando recibo`);
  const { [id]: _tirado, ...passos } = estado.passos;
  return { ...estado, passos };
}

/** Grava o motivo da recusa de um passo minerado com status 0. */
export function comRecusa(estado: Estado, id: string, recusa: string): Estado {
  const r = estado.passos[id];
  if (r === undefined || r.situacao !== "minerada" || r.status !== "reverted") throw new ErroDeEstado(`o passo ${id} não foi recusado`);
  return { ...estado, passos: { ...estado.passos, [id]: { ...r, recusa } } };
}

const HASH = /^0x[0-9a-f]{64}$/i;
const ENDERECO = /^0x[0-9a-f]{40}$/i;

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Confere se o estado lido serve para esta execução: mesma rede, mesmo plano e formato inteiro.
 * Qualquer problema é erro. Nunca "começa do zero" por conta própria: repetiria transações.
 */
export function conferirEstado(lido: unknown, chainId: number, assinaturaDoPlano: string, partes?: PartesDaAssinatura): Estado {
  if (!ehObjeto(lido) || lido["versao"] !== 1) {
    throw new ErroDeEstado("o arquivo de estado do setup não tem o formato esperado (versão 1)");
  }
  if (!ehObjeto(lido["passos"]) || !ehObjeto(lido["tentativasRecusadas"]) || !ehObjeto(lido["cadeados"])) {
    throw new ErroDeEstado("o arquivo de estado do setup está incompleto (passos, tentativasRecusadas ou cadeados)");
  }
  for (const [id, r] of Object.entries(lido["passos"])) {
    const ok =
      ehObjeto(r) &&
      (r["situacao"] === "assinada" || r["situacao"] === "minerada") &&
      typeof r["hash"] === "string" &&
      HASH.test(r["hash"]) &&
      typeof r["de"] === "string" &&
      ENDERECO.test(r["de"]) &&
      Number.isSafeInteger(r["nonce"]) &&
      (r["esperado"] === "success" || r["esperado"] === "reverted" || r["esperado"] === "qualquer") &&
      (r["hashesAnteriores"] === undefined ||
        (Array.isArray(r["hashesAnteriores"]) && r["hashesAnteriores"].every((h) => typeof h === "string" && HASH.test(h)))) &&
      (r["recusa"] === undefined || typeof r["recusa"] === "string") &&
      (r["situacao"] === "assinada"
        ? typeof r["bruta"] === "string" || r["reassinar"] === true
        : Number.isSafeInteger(r["bloco"]) && (r["status"] === "success" || r["status"] === "reverted"));
    if (!ok) throw new ErroDeEstado(`o arquivo de estado do setup tem um registro inválido no passo ${id}`);
  }
  const inicial = lido["nonceInicialDoAdmin"];
  if (inicial !== undefined && (!Number.isSafeInteger(inicial) || (inicial as number) < 0)) {
    throw new ErroDeEstado("o arquivo de estado do setup tem um nonceInicialDoAdmin inválido");
  }
  if (lido["chainId"] !== chainId) {
    throw new ErroDeEstado(
      `o arquivo de estado é da rede ${String(lido["chainId"])}, e esta execução é na rede ${chainId}. Cada rede tem a sua pasta em scripts/saida/.`,
    );
  }
  if (lido["assinaturaDoPlano"] !== assinaturaDoPlano) {
    const antes = ehObjeto(lido["partes"]) ? (lido["partes"] as Record<string, unknown>) : null;
    const mudou =
      antes !== null && partes !== undefined
        ? (Object.keys(NOMES_DAS_PARTES) as (keyof PartesDaAssinatura)[]).filter((k) => antes[k] !== partes[k]).map((k) => NOMES_DAS_PARTES[k])
        : [];
    const oQue =
      mudou.length > 0
        ? `mudou ${mudou.join("; e ")}`
        : "mudou a frase, o número de carteiras, a carteira que publica, a semente, o código dos contratos ou o próprio cenário";
    throw new ErroDeEstado(
      `o plano mudou desde a última execução: ${oQue}. ` +
        "Continuar por cima misturaria dois cenários na mesma rede. Volte à configuração da execução anterior (o mesmo .env); " +
        "só apague a pasta de saída se os contratos também forem publicados de novo. Nada foi enviado.",
    );
  }
  return lido as unknown as Estado;
}

/** Lê o arquivo de estado. `null`: não existe (primeira execução). Arquivo ilegível é erro. */
export function lerEstado(caminho: string): unknown {
  if (!existsSync(caminho)) return null;
  const texto = readFileSync(caminho, "utf8");
  try {
    const lido: unknown = JSON.parse(texto);
    if (lido === null) throw new Error("vazio");
    return lido;
  } catch (causa) {
    throw new ErroDeEstado(
      `o arquivo de estado ${caminho} está corrompido. Não continuo, para não repetir transações já mineradas. ` +
        "Confira o arquivo; os hashes já enviados estão nele e no explorador.",
      { cause: causa },
    );
  }
}

/** Grava por arquivo temporário e troca de nome: uma queda no meio não deixa o arquivo pela metade. */
export function gravarEstado(caminho: string, estado: Estado): void {
  gravarAtomico(caminho, JSON.stringify(estado, null, 2) + "\n");
}
