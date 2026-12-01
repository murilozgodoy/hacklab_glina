// O que o /verificar confere (seção 6.3 do CLAUDE.md, "O que o /verificar confere"). Dono: B (Nader).
// Nenhuma função daqui lança erro: entrada malformada ou fonte fora do ar vira recusa com código.
import type { Motor } from "./comprovante";
import { converterBRLparaCotas, precoECambio, ErroConversao } from "./conversao";
import { campoParaHex, hexParaCampo, raizDaFoto } from "./foto";
import {
  ErroDeFormato,
  calcularDesafio,
  motivoEhEstrito,
  pedidoEmNumeros,
  respostaEmNumeros,
  type PedidoEmNumeros,
} from "./pedido";
import type { Motivo, Pedido, Resposta, ValorPublicado } from "./tipos";

/**
 * Leituras on-chain, injetadas (contratos Cadeados/Raízes e ValorCota).
 * null quer dizer "não existe"; erro de consulta é exceção. São respostas diferentes.
 */
export type Fontes = {
  /** Raiz publicada para o snapshot (evento RaizPublicada). */
  raizPublicada(snapshotId: number): Promise<bigint | null>;
  /** Preço e câmbio do snapshot numa versão específica (ValorPublicado ou ValorCorrigido). */
  valor(snapshotId: number, versao: number): Promise<ValorPublicado | null>;
  /** Número da versão mais nova do valor daquele snapshot. */
  versaoAtual(snapshotId: number): Promise<number | null>;
};

/**
 * Nullifiers já vistos por quem verifica, por pedido. Desafio e nullifier chegam como
 * "0x" + 64 algarismos hexadecimais minúsculos. A versão do site guarda em localStorage.
 */
export type RegistroDeNullifiers = {
  jaVisto(desafio: string, nullifier: string): boolean;
  registrar(desafio: string, nullifier: string): void;
};

/** Registro que vive só na memória (testes e modo demonstração). */
export function criarRegistroEmMemoria(): RegistroDeNullifiers {
  const vistos = new Set<string>();
  return {
    jaVisto: (desafio, nullifier) => vistos.has(`${desafio}:${nullifier}`),
    registrar: (desafio, nullifier) => void vistos.add(`${desafio}:${nullifier}`),
  };
}

/** Os 5 itens da seção 6.3, nesta ordem. */
export type ItemConferido = "PROVA" | "RAIZ" | "DESAFIO" | "MINIMO" | "NULLIFIER";

export type CodigoFalha =
  // entrada
  | "PEDIDO_MALFORMADO"
  | "RESPOSTA_MALFORMADA"
  /** A prova chegou mais curta que a do circuito: cortada no caminho. Não diz nada sobre o comprovante. */
  | "COMPROVANTE_INCOMPLETO"
  | "ERRO_INESPERADO"
  // 1. prova
  | "PROVA_INVALIDA"
  | "PROVA_NAO_CONFERIDA"
  // 2. raiz
  | "SNAPSHOT_DIFERENTE"
  | "RAIZ_NAO_PUBLICADA"
  | "RAIZ_DIFERENTE"
  // 3. código de pedido
  | "PEDIDO_ADULTERADO"
  | "DESAFIO_DIFERENTE"
  // 4. mínimo
  | "VALOR_AUSENTE"
  | "VALOR_INVALIDO"
  | "MINIMO_DO_PEDIDO_DIFERENTE"
  | "MINIMO_DIFERENTE"
  // 2 e 4. a consulta falhou (não é o mesmo que "não existe")
  | "FONTE_INDISPONIVEL";

export type Checagem = { item: ItemConferido; ok: boolean; codigo: CodigoFalha | null };

/** Avisos não recusam o comprovante. */
export type Aviso =
  | "VALOR_CORRIGIDO_DEPOIS"
  | "NULLIFIER_REPETIDO"
  | "VERSAO_ATUAL_INDISPONIVEL"
  | "REGISTRO_INDISPONIVEL";

/** O que a tela mostra junto do resultado. Valores com 6 casas, em BigInt. */
export type DadosDaConferencia = {
  motivo: Motivo;
  /** true: "mais de" (investidor qualificado). false: "pelo menos". */
  estrito: boolean;
  valorBRL6: bigint;
  snapshotId: number;
  versaoValor: number;
  /** Versão mais nova publicada; null se não deu para saber. */
  versaoAtual: number | null;
  /** Data da foto, como publicada junto do preço; null se o valor não foi encontrado. */
  dataISO: string | null;
  /** Mínimo recalculado aqui com o preço e o câmbio da versaoValor; null se não deu para recalcular. */
  minimo: bigint | null;
  precoCotaUSD6: bigint | null;
  cambioBRLporUSD6: bigint | null;
};

export type ResultadoConferencia = {
  confirmado: boolean;
  /** Sempre 5, na ordem da seção 6.3: PROVA, RAIZ, DESAFIO, MINIMO, NULLIFIER. */
  checagens: Checagem[];
  avisos: Aviso[];
  /** null só quando o pedido é malformado. */
  dados: DadosDaConferencia | null;
};

const ITENS: ItemConferido[] = ["PROVA", "RAIZ", "DESAFIO", "MINIMO", "NULLIFIER"];

const ok = (item: ItemConferido): Checagem => ({ item, ok: true, codigo: null });
const falha = (item: ItemConferido, codigo: CodigoFalha): Checagem => ({ item, ok: false, codigo });

function tudoFalhou(codigo: CodigoFalha, dados: DadosDaConferencia | null, avisos: Aviso[] = []): ResultadoConferencia {
  return { confirmado: false, checagens: ITENS.map((item) => falha(item, codigo)), avisos, dados };
}

function acrescentar(avisos: Aviso[], aviso: Aviso): void {
  if (!avisos.includes(aviso)) avisos.push(aviso);
}

type ExameDoPedido = {
  /** O desafio recalculado a partir dos campos é o que está no pedido? */
  desafio: CodigoFalha | null;
  /** O mínimo recalculado com o preço e o câmbio da versaoValor é o que está no pedido? */
  minimo: CodigoFalha | null;
  minimoRecalculado: bigint | null;
  avisos: Aviso[];
  dados: DadosDaConferencia;
};

// A parte da conferência que só depende do pedido e das fontes. Serve aos dois lados:
// quem verifica (conferirResposta) e o investidor antes de gerar (conferirPedido). Nunca lança.
async function examinarPedido(p: PedidoEmNumeros, fontes: Fontes): Promise<ExameDoPedido> {
  const avisos: Aviso[] = [];
  const estrito = motivoEhEstrito(p.motivo);
  const dados: DadosDaConferencia = {
    motivo: p.motivo,
    estrito,
    valorBRL6: p.valorBRL6,
    snapshotId: p.snapshotId,
    versaoValor: p.versaoValor,
    versaoAtual: null,
    dataISO: null,
    minimo: null,
    precoCotaUSD6: null,
    cambioBRLporUSD6: null,
  };

  // (a) o código de pedido é recalculado a partir dos campos.
  let desafio: CodigoFalha | null;
  try {
    desafio = (await calcularDesafio(p)) === p.desafio ? null : "PEDIDO_ADULTERADO";
  } catch {
    desafio = "PEDIDO_ADULTERADO";
  }

  // (b) o mínimo é recalculado com o preço e o câmbio da versão que o pedido guardou.
  let minimo: CodigoFalha | null = null;
  let valor: ValorPublicado | null = null;
  try {
    valor = await fontes.valor(p.snapshotId, p.versaoValor);
    if (valor === null || valor === undefined) minimo = "VALOR_AUSENTE"; // (d)
  } catch {
    minimo = "FONTE_INDISPONIVEL";
  }
  if (valor !== null && valor !== undefined) {
    try {
      if (typeof valor !== "object" || valor.versao !== p.versaoValor) throw new ErroConversao("PRECO_INVALIDO");
      const { precoCotaUSD6, cambioBRLporUSD6 } = precoECambio(valor);
      dados.minimo = converterBRLparaCotas({ valorBRL6: p.valorBRL6, precoCotaUSD6, cambioBRLporUSD6, estrito });
      dados.precoCotaUSD6 = precoCotaUSD6;
      dados.cambioBRLporUSD6 = cambioBRLporUSD6;
      dados.dataISO = typeof valor.dataISO === "string" ? valor.dataISO : null;
      if (dados.minimo !== p.minimo) minimo = "MINIMO_DO_PEDIDO_DIFERENTE";
    } catch {
      minimo = "VALOR_INVALIDO";
    }
  }

  // (c) correção publicada depois do pedido: o comprovante honesto continua valendo, com aviso.
  try {
    const atual = await fontes.versaoAtual(p.snapshotId);
    if (typeof atual === "number" && Number.isInteger(atual)) {
      dados.versaoAtual = atual;
      if (atual > p.versaoValor) acrescentar(avisos, "VALOR_CORRIGIDO_DEPOIS");
    }
  } catch {
    acrescentar(avisos, "VERSAO_ATUAL_INDISPONIVEL");
  }

  return { desafio, minimo, minimoRecalculado: dados.minimo, avisos, dados };
}

export type EntradaConferencia = {
  pedido: Pedido;
  resposta: Resposta;
  motor: Pick<Motor, "verificarComprovante">;
  fontes: Fontes;
  nullifiers: RegistroDeNullifiers;
};

/**
 * Confere a resposta do investidor contra o pedido de quem verifica. As 5 checagens da seção 6.3:
 *  1. PROVA      a prova é válida para os valores públicos da resposta;
 *  2. RAIZ       a raiz da resposta é a publicada on-chain para o snapshot do pedido;
 *  3. DESAFIO    o código de pedido, recalculado dos campos do pedido, é o do pedido e o da resposta;
 *  4. MINIMO     o mínimo, recalculado com o preço e o câmbio da versaoValor, é o do pedido e o da resposta;
 *  5. NULLIFIER  repetição no mesmo pedido é sinalizada (aviso NULLIFIER_REPETIDO), não recusada.
 * Todas rodam, mesmo que uma falhe, para a tela mostrar cada uma. Nullifier novo só é registrado
 * quando o comprovante é confirmado. Nunca lança.
 */
export async function conferirResposta(e: EntradaConferencia): Promise<ResultadoConferencia> {
  try {
    return await conferir(e);
  } catch {
    return tudoFalhou("ERRO_INESPERADO", null);
  }
}

async function conferir(e: EntradaConferencia): Promise<ResultadoConferencia> {
  let p: PedidoEmNumeros;
  try {
    p = pedidoEmNumeros(e?.pedido);
  } catch {
    return tudoFalhou("PEDIDO_MALFORMADO", null);
  }
  const exame = await examinarPedido(p, e.fontes);
  const avisos = exame.avisos;

  let r;
  try {
    r = respostaEmNumeros(e.resposta);
  } catch (erro) {
    const incompleto = erro instanceof ErroDeFormato && erro.codigo === "COMPROVANTE_INCOMPLETO";
    return tudoFalhou(incompleto ? "COMPROVANTE_INCOMPLETO" : "RESPOSTA_MALFORMADA", exame.dados, avisos);
  }

  // 1. A prova vale para os valores públicos que a resposta declara.
  let prova: Checagem;
  try {
    const valida = await e.motor.verificarComprovante({
      prova: r.prova,
      publicos: { raiz: r.raiz, minimo: r.minimo, desafio: r.desafio, nullifier: r.nullifier },
    });
    prova = valida === true ? ok("PROVA") : falha("PROVA", "PROVA_INVALIDA");
  } catch {
    prova = falha("PROVA", "PROVA_NAO_CONFERIDA");
  }

  // 2. A raiz é a publicada para o snapshot do pedido (e).
  let raiz: Checagem;
  if (r.snapshotId !== p.snapshotId) {
    raiz = falha("RAIZ", "SNAPSHOT_DIFERENTE");
  } else {
    try {
      const publicada = await e.fontes.raizPublicada(p.snapshotId);
      if (publicada === null || publicada === undefined) raiz = falha("RAIZ", "RAIZ_NAO_PUBLICADA");
      else raiz = publicada === r.raiz ? ok("RAIZ") : falha("RAIZ", "RAIZ_DIFERENTE");
    } catch {
      raiz = falha("RAIZ", "FONTE_INDISPONIVEL");
    }
  }

  // 3. O código de pedido é o que foi gerado aqui.
  const desafio =
    exame.desafio !== null
      ? falha("DESAFIO", exame.desafio)
      : r.desafio === p.desafio
        ? ok("DESAFIO")
        : falha("DESAFIO", "DESAFIO_DIFERENTE");

  // 4. O mínimo é o recalculado aqui. O investidor não consegue escolher um menor.
  const minimo =
    exame.minimo !== null
      ? falha("MINIMO", exame.minimo)
      : r.minimo === exame.minimoRecalculado
        ? ok("MINIMO")
        : falha("MINIMO", "MINIMO_DIFERENTE");

  // 5. Nullifier repetido no mesmo pedido: sinaliza, não recusa (f).
  const textoDesafio = campoParaHex(p.desafio);
  const textoNullifier = campoParaHex(r.nullifier);
  let repetido = false;
  try {
    repetido = e.nullifiers.jaVisto(textoDesafio, textoNullifier) === true;
    if (repetido) acrescentar(avisos, "NULLIFIER_REPETIDO");
  } catch {
    acrescentar(avisos, "REGISTRO_INDISPONIVEL");
  }

  const checagens = [prova, raiz, desafio, minimo, ok("NULLIFIER")];
  const confirmado = checagens.every((c) => c.ok);
  if (confirmado && !repetido) {
    try {
      e.nullifiers.registrar(textoDesafio, textoNullifier);
    } catch {
      acrescentar(avisos, "REGISTRO_INDISPONIVEL");
    }
  }
  return { confirmado, checagens, avisos, dados: exame.dados };
}

export type ResultadoPedido = {
  ok: boolean;
  /** PEDIDO_MALFORMADO, PEDIDO_ADULTERADO, VALOR_AUSENTE, VALOR_INVALIDO, MINIMO_DO_PEDIDO_DIFERENTE ou FONTE_INDISPONIVEL. */
  falha: CodigoFalha | null;
  avisos: Aviso[];
  dados: DadosDaConferencia | null;
};

/**
 * Lado do investidor, antes de gerar o comprovante: o pedido recebido é coerente?
 * Recalcula o código de pedido e o mínimo. Sem isso, um pedido poderia mostrar "R$ 60 mil" na tela
 * e levar um mínimo bem maior, e o comprovante revelaria mais do que o investidor aceitou. Nunca lança.
 */
export async function conferirPedido(e: { pedido: Pedido; fontes: Fontes }): Promise<ResultadoPedido> {
  try {
    let p: PedidoEmNumeros;
    try {
      p = pedidoEmNumeros(e?.pedido);
    } catch {
      return { ok: false, falha: "PEDIDO_MALFORMADO", avisos: [], dados: null };
    }
    const exame = await examinarPedido(p, e.fontes);
    const motivoDaFalha = exame.desafio ?? exame.minimo;
    return { ok: motivoDaFalha === null, falha: motivoDaFalha, avisos: exame.avisos, dados: exame.dados };
  } catch {
    return { ok: false, falha: "ERRO_INESPERADO", avisos: [], dados: null };
  }
}

/**
 * O navegador recalcula a raiz da foto baixada e compara com a publicada on-chain (seção 5.2).
 * false para foto adulterada, malformada ou sem raiz publicada. Nunca lança.
 */
export async function conferirFoto(foto: unknown, raizPublicada: bigint | null): Promise<boolean> {
  try {
    if (typeof raizPublicada !== "bigint") return false;
    return (await raizDaFoto(foto as Parameters<typeof raizDaFoto>[0])) === raizPublicada;
  } catch {
    return false;
  }
}

/** Formato de web/public/dev/fontes.json (gerado por scripts/dev-foto.ts). */
export type DadosDeFontes = {
  /** snapshotId -> raiz, "0x" + 64 algarismos hexadecimais. */
  raizes: Record<string, string>;
  /** snapshotId -> todas as versões do valor, da primeira à mais nova. */
  valores: Record<string, ValorPublicado[]>;
};

/**
 * Fontes lidas de um objeto em memória, no lugar das leituras on-chain.
 * Para desenvolvimento e testes, enquanto os contratos não estão publicados. Dado malformado responde null.
 */
export function fontesDeDados(dados: unknown): Fontes {
  const d = (typeof dados === "object" && dados !== null ? dados : {}) as Partial<DadosDeFontes>;
  const versoes = (snapshotId: number): ValorPublicado[] => {
    const lista = d.valores?.[String(snapshotId)];
    if (!Array.isArray(lista)) return [];
    return lista.filter((v) => typeof v === "object" && v !== null && Number.isInteger(v.versao));
  };
  return {
    raizPublicada: async (snapshotId) => hexParaCampo(d.raizes?.[String(snapshotId)]),
    valor: async (snapshotId, versao) => versoes(snapshotId).find((v) => v.versao === versao) ?? null,
    versaoAtual: async (snapshotId) => {
      const lista = versoes(snapshotId);
      return lista.length === 0 ? null : Math.max(...lista.map((v) => v.versao));
    },
  };
}
