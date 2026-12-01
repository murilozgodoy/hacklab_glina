// Estado do setup: o arquivo scripts/saida/<chainId>/estado.json, que deixa o script continuar de
// onde parou sem repetir transação já minerada.
//
// Cada passo passa por duas situações:
//   "assinada": a transação foi assinada e gravada AQUI antes de ir para a rede. Se o script cair
//               nesse meio, a próxima execução acha o recibo pelo hash ou reenvia exatamente a mesma
//               transação (mesmo nonce, mesmo hash): nunca existem duas cópias mineradas.
//   "minerada": entrou num bloco. Guarda bloco, hora, status e gás. Nunca mais é enviada.
//
// O arquivo não guarda segredo: nem chave, nem frase, nem segredo de cadeado. A transação assinada
// que fica aqui até ser minerada é a mesma que vai a público na rede.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Endereco, TentativaRecusada } from "@hacklab/nucleo";
import type { Hex } from "viem";

/** "qualquer": os dois resultados são aceitos (registro de cadeado, que pode perder a corrida pela impressão). */
export type Esperado = "success" | "reverted" | "qualquer";

export type RegistroDePasso = {
  situacao: "assinada" | "minerada";
  de: Endereco;
  nonce: number;
  hash: Hex;
  /** Transação assinada, em hexadecimal. Só existe enquanto a situação é "assinada". */
  bruta?: Hex;
  esperado: Esperado;
  bloco?: number;
  timestamp?: number;
  status?: "success" | "reverted";
  gasUsado?: string;
  precoDoGas?: string;
  /** Endereço do contrato criado, nos passos de publicação. */
  contrato?: Endereco;
};

export type Recibo = {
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

export type Estado = {
  versao: 1;
  chainId: number;
  assinaturaDoPlano: string;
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

export function estadoNovo(chainId: number, assinaturaDoPlano: string): Estado {
  return { versao: 1, chainId, assinaturaDoPlano, passos: {}, tentativasRecusadas: {}, cadeados: {} };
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
  const { bruta: _descartada, ...resto } = anterior;
  return { ...estado, passos: { ...estado.passos, [id]: { ...resto, situacao: "minerada", ...recibo } } };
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
export function conferirEstado(lido: unknown, chainId: number, assinaturaDoPlano: string): Estado {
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
      (r["situacao"] === "assinada"
        ? typeof r["bruta"] === "string"
        : Number.isSafeInteger(r["bloco"]) && (r["status"] === "success" || r["status"] === "reverted"));
    if (!ok) throw new ErroDeEstado(`o arquivo de estado do setup tem um registro inválido no passo ${id}`);
  }
  if (lido["chainId"] !== chainId) {
    throw new ErroDeEstado(
      `o arquivo de estado é da rede ${String(lido["chainId"])}, e esta execução é na rede ${chainId}. Cada rede tem a sua pasta em scripts/saida/.`,
    );
  }
  if (lido["assinaturaDoPlano"] !== assinaturaDoPlano) {
    throw new ErroDeEstado(
      "o plano mudou desde a última execução (frase, número de carteiras, preço ou o próprio cenário). " +
        "Continuar por cima misturaria dois cenários na mesma rede. Volte à configuração anterior; " +
        "só apague a pasta de saída se os contratos também forem publicados de novo.",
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
  mkdirSync(dirname(caminho), { recursive: true });
  const temporario = `${caminho}.tmp`;
  writeFileSync(temporario, JSON.stringify(estado, null, 2) + "\n");
  renameSync(temporario, caminho);
}
