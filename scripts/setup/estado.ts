// Estado do setup: o arquivo scripts/saida/<chainId>/estado.json, que deixa o script continuar de
// onde parou sem repetir transação já minerada.
//
// Cada passo passa por duas situações:
//   "assinada": a transação foi assinada e gravada AQUI antes de ir para a rede. Se o script cair
//               nesse meio, a próxima execução acha o recibo pelo hash ou reenvia exatamente a mesma
//               transação (mesmo nonce, mesmo hash): nunca existem duas cópias mineradas.
//   "minerada": entrou num bloco. Guarda bloco, hora, status e gás. Nunca mais é enviada.
//
// Uma terceira situação, "conflito", para tudo: a vez (nonce) do passo já foi usada na rede e nenhuma
// das transações dele foi achada (nem pelo recibo, nem pela própria transação, em cada RPC). Pode ser
// só um RPC atrasado, ou outra transação na vez dele. O registro fica INTEIRO (hashes, vez, motivo):
// apagar e assinar de novo numa vez nova repetiria o passo se a transação antiga estiver minerada.
// O setup resolve sozinho só quando acha uma das transações minerada. Fora isso, só com a pessoa
// informando o hash da transação que ocupa a vez (--resolver-conflito <passo> --nao-minerou <hash>):
// se ela é a MESMA chamada do passo (outra execução com as mesmas chaves), o passo fica feito com
// esse hash; se é outra chamada, o passo é assinado de novo numa vez nova, uma vez só.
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

/** Por que o passo entrou em CONFLITO. */
export type MotivoDoConflito = {
  motivo: string;
  /** Quantas vezes (nonce) a carteira já tinha usado na rede, pelo RPC que respondeu. */
  vezNaRede: number | null;
  /** Data e hora (ISO) em que o conflito foi gravado. */
  em: string;
};

export type RegistroDePasso = {
  situacao: "assinada" | "minerada" | "conflito";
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
  /** Só na situação "conflito". */
  conflito?: MotivoDoConflito;
  /**
   * A transação minerada (`hash`) não foi assinada por esta execução: é a MESMA chamada do passo,
   * assinada fora (outra execução com as mesmas chaves) e achada pelo --nao-minerou <hash>.
   */
  assinadaFora?: true;
};

/** Passo que saiu do CONFLITO porque a pessoa conferiu no explorador que nenhuma transação dele entrou em bloco. */
export type ConflitoResolvido = {
  passo: string;
  como: "nao-minerou";
  /** Vezes (nonce) usadas pela carteira na rede quando foi resolvido: a vez do registro foi usada por outra transação. */
  vezNaRede: number;
  /** A transação que ocupa a vez do registro, informada pela pessoa e conferida em cada RPC (em bloco finalizado). */
  hashDaVez?: Hex;
  em: string;
  /** O registro inteiro, com todos os hashes, como estava no CONFLITO. */
  registro: RegistroDePasso;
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
  /** Histórico dos CONFLITOS resolvidos pela pessoa com --nao-minerou. Nunca é apagado. */
  conflitosResolvidos?: ConflitoResolvido[];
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

export type Situacao = "novo" | "retomar" | "feito" | "falhou" | "conflito";

/**
 * - "novo": nunca foi assinado.
 * - "retomar": foi assinado, mas não se sabe se entrou em bloco. Procurar o recibo; se não houver, reenviar a MESMA transação.
 * - "feito": minerado com o resultado esperado. Nunca é enviado de novo.
 * - "falhou": minerado com o resultado contrário ao esperado. O script para; alguém precisa olhar.
 * - "conflito": a vez foi usada e nenhuma transação do passo foi achada. O script para; nada é enviado.
 */
export function situacaoDoPasso(estado: Estado, id: string): Situacao {
  const r = estado.passos[id];
  if (r === undefined) return "novo";
  if (r.situacao === "assinada") return "retomar";
  if (r.situacao === "conflito") return "conflito";
  return r.esperado === "qualquer" || r.status === r.esperado ? "feito" : "falhou";
}

/** Separa os passos do plano, na ordem dada, pelo que ainda há a fazer com cada um. */
export function oQueFalta(
  ids: readonly string[],
  estado: Estado,
): { feitos: string[]; retomar: string[]; novos: string[]; falharam: string[]; conflitos: string[] } {
  const resultado = { feitos: [] as string[], retomar: [] as string[], novos: [] as string[], falharam: [] as string[], conflitos: [] as string[] };
  for (const id of ids) {
    const situacao = situacaoDoPasso(estado, id);
    if (situacao === "feito") resultado.feitos.push(id);
    else if (situacao === "retomar") resultado.retomar.push(id);
    else if (situacao === "novo") resultado.novos.push(id);
    else if (situacao === "conflito") resultado.conflitos.push(id);
    else resultado.falharam.push(id);
  }
  return resultado;
}

/** Ids dos passos em CONFLITO, em qualquer fase. */
export function conflitosPendentes(estado: Estado): string[] {
  return Object.entries(estado.passos)
    .filter(([, r]) => r.situacao === "conflito")
    .map(([id]) => id);
}

/** Vezes (nonce) da carteira usadas por transações de fora do setup, segundo os CONFLITOS resolvidos pela pessoa. */
export function vezesDeFora(estado: Estado, de: string): number[] {
  return (estado.conflitosResolvidos ?? []).filter((c) => c.registro.de === de).map((c) => c.registro.nonce);
}

/** Grava a transação assinada de um passo. Não mexe no estado recebido. */
export function comAssinatura(estado: Estado, id: string, registro: RegistroDePasso): Estado {
  if (estado.passos[id]?.situacao === "minerada") {
    throw new ErroDeEstado(`o passo ${id} já foi minerado e não pode ser assinado de novo`);
  }
  if (estado.passos[id]?.situacao === "conflito") {
    throw new ErroDeEstado(`o passo ${id} está em CONFLITO e não pode ser assinado de novo (veja --resolver-conflito)`);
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
  // Vale também para um passo em CONFLITO: o recibo de uma das transações dele resolve o conflito.
  const { bruta: _descartada, reassinar: _r, hashesAnteriores: _h, conflito: _c, ...resto } = anterior;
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
 * Passo assinado cuja vez (nonce) já foi usada na rede, sem nenhuma transação dele achada: fica em
 * CONFLITO, com tudo o que tinha (hashes, vez, transação assinada) e o motivo. Nunca volta a ser novo
 * sozinho. Substitui o antigo "tirar do estado", que permitia assinar o passo de novo numa vez nova
 * mesmo com a transação antiga minerada (um nó atrasado basta para isso).
 */
export function comConflito(estado: Estado, id: string, motivo: MotivoDoConflito): Estado {
  const r = estado.passos[id];
  if (r?.situacao !== "assinada") throw new ErroDeEstado(`o passo ${id} não está esperando recibo: não pode entrar em CONFLITO`);
  return { ...estado, passos: { ...estado.passos, [id]: { ...r, situacao: "conflito", conflito: { ...motivo } } } };
}

/** CONFLITO cuja vez (nonce) ainda está livre na rede: volta a esperar recibo na MESMA vez, com tudo o que tinha. */
export function voltarAEsperar(estado: Estado, id: string): Estado {
  const r = estado.passos[id];
  if (r?.situacao !== "conflito") throw new ErroDeEstado(`o passo ${id} não está em CONFLITO`);
  const { conflito: _c, ...resto } = r;
  return { ...estado, passos: { ...estado.passos, [id]: { ...resto, situacao: "assinada" } } };
}

/**
 * A vez (nonce) do passo foi usada por OUTRA chamada: a pessoa informou o hash dela
 * (--resolver-conflito <passo> --nao-minerou <hash>) e o setup conferiu, em cada RPC, quem assinou,
 * a vez, o bloco finalizado e que a chamada é outra. O registro vai inteiro para o histórico
 * (conflitosResolvidos), com o hash conferido, e o passo volta a ser novo: a próxima assinatura usa
 * uma vez nova, uma vez só.
 */
export function resolvidoSemMinerar(estado: Estado, id: string, dados: { vezNaRede: number; em: string; hashDaVez?: Hex }): Estado {
  const r = estado.passos[id];
  if (r?.situacao !== "conflito") throw new ErroDeEstado(`o passo ${id} não está em CONFLITO`);
  if (dados.hashDaVez !== undefined && hashesDoPasso(r).includes(dados.hashDaVez)) {
    throw new ErroDeEstado(`a transação ${dados.hashDaVez} é do próprio passo ${id}: não ocupa a vez dele por fora`);
  }
  const { [id]: _tirado, ...passos } = estado.passos;
  const resolvido: ConflitoResolvido = {
    passo: id,
    como: "nao-minerou",
    vezNaRede: dados.vezNaRede,
    ...(dados.hashDaVez !== undefined ? { hashDaVez: dados.hashDaVez } : {}),
    em: dados.em,
    registro: r,
  };
  return { ...estado, passos, conflitosResolvidos: [...(estado.conflitosResolvidos ?? []), resolvido] };
}

/**
 * A vez (nonce) do passo em CONFLITO foi ocupada pela MESMA chamada do passo (mesmo destino e mesmos
 * dados), assinada fora desta execução: outra execução com as mesmas chaves. O passo está feito com a
 * transação dela: grava o recibo com esse hash e marca `assinadaFora`. As transações deste setup
 * ficam em `hashesAnteriores` (nenhuma pode entrar: a vez já foi usada). Nada é reassinado.
 */
export function comReciboDeFora(estado: Estado, id: string, recibo: Recibo & { hash: Hex }): Estado {
  const anterior = estado.passos[id];
  if (anterior?.situacao !== "conflito") throw new ErroDeEstado(`o passo ${id} não está em CONFLITO`);
  const { bruta: _b, reassinar: _r, hashesAnteriores: _h, conflito: _c, ...resto } = anterior;
  const { hash, ...dados } = recibo;
  const nossas = hashesDoPasso(anterior).filter((h) => h !== hash);
  return {
    ...estado,
    passos: { ...estado.passos, [id]: { ...resto, hash, hashesAnteriores: nossas, situacao: "minerada", assinadaFora: true, ...dados } },
  };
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
  const registroValido = (r: unknown): boolean =>
    ehObjeto(r) &&
    (r["situacao"] === "assinada" || r["situacao"] === "minerada" || r["situacao"] === "conflito") &&
    typeof r["hash"] === "string" &&
    HASH.test(r["hash"]) &&
    typeof r["de"] === "string" &&
    ENDERECO.test(r["de"]) &&
    Number.isSafeInteger(r["nonce"]) &&
    (r["esperado"] === "success" || r["esperado"] === "reverted" || r["esperado"] === "qualquer") &&
    (r["hashesAnteriores"] === undefined ||
      (Array.isArray(r["hashesAnteriores"]) && r["hashesAnteriores"].every((h) => typeof h === "string" && HASH.test(h)))) &&
    (r["recusa"] === undefined || typeof r["recusa"] === "string") &&
    (r["assinadaFora"] === undefined || (r["assinadaFora"] === true && r["situacao"] === "minerada")) &&
    (r["situacao"] === "conflito"
      ? ehObjeto(r["conflito"]) && typeof r["conflito"]["motivo"] === "string" && typeof r["conflito"]["em"] === "string"
      : r["conflito"] === undefined) &&
    (r["situacao"] === "minerada"
      ? Number.isSafeInteger(r["bloco"]) && (r["status"] === "success" || r["status"] === "reverted")
      : typeof r["bruta"] === "string" || r["reassinar"] === true);
  const resolvidos = lido["conflitosResolvidos"];
  if (
    resolvidos !== undefined &&
    !(
      Array.isArray(resolvidos) &&
      resolvidos.every(
        (c) =>
          ehObjeto(c) &&
          typeof c["passo"] === "string" &&
          c["como"] === "nao-minerou" &&
          Number.isSafeInteger(c["vezNaRede"]) &&
          (c["hashDaVez"] === undefined || (typeof c["hashDaVez"] === "string" && HASH.test(c["hashDaVez"]))) &&
          typeof c["em"] === "string" &&
          registroValido(c["registro"]),
      )
    )
  ) {
    throw new ErroDeEstado("o arquivo de estado do setup tem o histórico de conflitos (conflitosResolvidos) fora do formato");
  }
  for (const [id, r] of Object.entries(lido["passos"])) {
    const ok = registroValido(r);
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
