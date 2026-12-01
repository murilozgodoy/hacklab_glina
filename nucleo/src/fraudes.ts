// "Tente fraudar": as quatro tentativas que a página /auditar deixa qualquer pessoa fazer. Dono: C (Murilo).
// Roda no Node e no navegador. Nada aqui decide o resultado por conta própria: cada tentativa passa
// pela mesma conferência que as telas usam (o circuito ao gerar, conferirResposta ao conferir, auditarFoto
// na foto). Três situações (revisão de 01/12):
//  - "barrada": a conferência recusou PELO MOTIVO ESPERADO daquela tentativa (ESPERADO, abaixo);
//  - "passou": a conferência aceitou a fraude. Seria um defeito, e a tela diz isso;
//  - "nao_testada": qualquer outro motivo (rede fora do ar, motor parado, erro inesperado, recusa por
//    outra razão). Falha de infraestrutura nunca vira "barrada". Nenhuma tentativa lança.
//
// O cenário é o da demo: um pedido de aluguel de R$ 60 mil, comprovado de verdade com o segredo de
// demonstração de uma carteira de exemplo. As tentativas partem desse comprovante honesto.
import type { Comprovante, EntradaComprovante, Motor } from "./comprovante";
import {
  conferirFoto,
  conferirResposta,
  criarRegistroEmMemoria,
  type Checagem,
  type CodigoFalha,
  type Fontes,
  type ResultadoConferencia,
} from "./conferencia";
import { MODULO_BN254 } from "./constantes";
import { campoParaHex, validarFoto } from "./foto";
import { criarPedido, montarResposta, prepararEntrada, respostaParaComprovante } from "./pedido";
import { auditarFoto } from "./snapshot";
import type { Foto, Pedido, Resposta, ValorPublicado } from "./tipos";

export type Tentativa = "SEM_O_SEGREDO" | "UMA_LETRA_TROCADA" | "OUTRO_PEDIDO" | "SALDO_TROCADO_NA_FOTO";
export const TENTATIVAS: readonly Tentativa[] = ["SEM_O_SEGREDO", "UMA_LETRA_TROCADA", "OUTRO_PEDIDO", "SALDO_TROCADO_NA_FOTO"];

/** R$ 60.000,00, o valor do pedido de exemplo (6 casas). */
export const VALOR_DO_CENARIO_BRL6 = 60_000_000_000n;

export type Cenario = {
  foto: Foto;
  valor: ValorPublicado;
  pedido: Pedido;
  /** A entrada honesta do motor: o segredo certo, a linha, o caminho e a raiz da foto. */
  entrada: EntradaComprovante;
  /** O comprovante honesto, como viaja até quem pediu. */
  resposta: Resposta;
  /** A conferência do comprovante honesto: o controle (tem de ser confirmado). */
  honesto: ResultadoConferencia;
};

export type MotivoSemCenario =
  | "FOTO_NAO_CONFERE"
  | "SEM_VALOR"
  | "FOTO_DE_OUTRA_DATA"
  | "CADEADO_FORA_DA_FOTO"
  | "SALDO_INSUFICIENTE"
  | "HONESTO_RECUSADO";

/**
 * Monta o cenário honesto: confere a foto contra a raiz publicada, faz o pedido com o preço publicado,
 * gera o comprovante com o segredo dado e confere. Só há cenário se o comprovante honesto for confirmado.
 * Consulta que falha (rede fora do ar) lança; "não dá para montar" devolve o motivo.
 */
export async function prepararCenario(e: {
  foto: unknown;
  segredo: bigint;
  fontes: Fontes;
  motor: Motor;
  valorBRL6?: bigint;
}): Promise<{ ok: true; cenario: Cenario } | { ok: false; motivo: MotivoSemCenario }> {
  let foto: Foto;
  try {
    foto = validarFoto(e.foto);
  } catch {
    return { ok: false, motivo: "FOTO_NAO_CONFERE" };
  }
  if (!(await conferirFoto(foto, await e.fontes.raizPublicada(foto.snapshotId)))) return { ok: false, motivo: "FOTO_NAO_CONFERE" };
  const versao = await e.fontes.versaoAtual(foto.snapshotId);
  const valor = versao === null ? null : await e.fontes.valor(foto.snapshotId, versao);
  if (valor === null) return { ok: false, motivo: "SEM_VALOR" };

  const pedido = await criarPedido({ motivo: "ALUGUEL", valorBRL6: e.valorBRL6 ?? VALOR_DO_CENARIO_BRL6, snapshotId: foto.snapshotId, valor });
  const preparo = await prepararEntrada({ segredo: e.segredo, foto, pedido });
  if (preparo.situacao !== "PRONTO") return { ok: false, motivo: preparo.situacao };

  const resposta = montarResposta(await e.motor.gerarComprovante(preparo.entrada), foto.snapshotId);
  const honesto = await conferirResposta({ pedido, resposta, motor: e.motor, fontes: e.fontes, nullifiers: criarRegistroEmMemoria() });
  if (!honesto.confirmado) return { ok: false, motivo: "HONESTO_RECUSADO" };
  return { ok: true, cenario: { foto, valor, pedido, entrada: preparo.entrada, resposta, honesto } };
}

export type SituacaoDaTentativa = "barrada" | "passou" | "nao_testada";

/** Por que a tentativa não pôde ser testada, em grupos que a tela explica em linguagem simples. */
export type MotivoNaoTestada =
  /** O registro público não respondeu, ou respondeu sem o dado (rede fora do ar ou atrasada). */
  | "REDE"
  /** O motor do comprovante, neste aparelho, não conseguiu gerar ou conferir. */
  | "MOTOR"
  /** A conferência recusou por um motivo diferente do que a tentativa testa: não diz nada sobre ela. */
  | "OUTRA_RECUSA"
  | "ERRO_INESPERADO";

export type OndeParou = "NAO_GEROU" | "PROVA" | "RAIZ" | "DESAFIO" | "MINIMO" | "NULLIFIER";

export type ResultadoDaTentativa = {
  tentativa: Tentativa;
  situacao: SituacaoDaTentativa;
  /** Onde parou: o comprovante nem foi gerado, ou qual conferência recusou. `null` se passou. */
  onde: OndeParou | null;
  /** O código da recusa na conferência, quando houve. */
  codigo: CodigoFalha | null;
  /** Só em "nao_testada". */
  motivo: MotivoNaoTestada | null;
  /** Só na tentativa da foto: a raiz refeita da foto adulterada e a publicada no contrato. */
  raizCalculada?: string;
  raizPublicada?: string | null;
};

/** A única recusa que conta como "barrada" em cada tentativa. */
export const ESPERADO: Readonly<Record<Tentativa, { onde: OndeParou; codigo: CodigoFalha | null }>> = {
  SEM_O_SEGREDO: { onde: "NAO_GEROU", codigo: null },
  UMA_LETRA_TROCADA: { onde: "PROVA", codigo: "PROVA_INVALIDA" },
  OUTRO_PEDIDO: { onde: "DESAFIO", codigo: "DESAFIO_DIFERENTE" },
  SALDO_TROCADO_NA_FOTO: { onde: "RAIZ", codigo: "RAIZ_DIFERENTE" },
};

/** As conferências que as tentativas usam. A página usa as de verdade; os testes trocam por falsas. */
export type Conferencias = { conferirResposta: typeof conferirResposta; auditarFoto: typeof auditarFoto };
type Auxiliares = { fontes: Fontes; conferencias?: Partial<Conferencias> | undefined };

function conferenciasDe(a: Auxiliares): Conferencias {
  return {
    conferirResposta: a.conferencias?.conferirResposta ?? conferirResposta,
    auditarFoto: a.conferencias?.auditarFoto ?? auditarFoto,
  };
}

/** "Não foi possível testar agora". A tela também usa quando nem chegou a rodar a tentativa. */
export function naoTestada(
  tentativa: Tentativa,
  motivo: MotivoNaoTestada,
  onde: OndeParou | null = null,
  codigo: CodigoFalha | null = null,
): ResultadoDaTentativa {
  return { tentativa, situacao: "nao_testada", onde, codigo, motivo };
}

function motivoDoCodigo(codigo: CodigoFalha | null): MotivoNaoTestada {
  switch (codigo) {
    case "FONTE_INDISPONIVEL":
    case "RAIZ_NAO_PUBLICADA":
    case "VALOR_AUSENTE":
      return "REDE";
    // Fora da tentativa (b), uma prova recusada é a do comprovante honesto: o motor não está conferindo.
    case "PROVA_INVALIDA":
    case "PROVA_NAO_CONFERIDA":
      return "MOTOR";
    case "ERRO_INESPERADO":
    case null:
      return "ERRO_INESPERADO";
    default:
      return "OUTRA_RECUSA";
  }
}

/** "nao_testada" a partir da primeira checagem recusada que não é a esperada. */
function porRecusa(tentativa: Tentativa, recusa: Checagem | undefined): ResultadoDaTentativa {
  return naoTestada(tentativa, motivoDoCodigo(recusa?.codigo ?? null), recusa?.item ?? null, recusa?.codigo ?? null);
}

/**
 * Lê a conferência de uma tentativa. "barrada" só se a única checagem recusada for a esperada, com o
 * código esperado. Confirmado: "passou". O resto: "nao_testada", com a primeira recusa inesperada.
 */
function daConferencia(tentativa: Tentativa, r: ResultadoConferencia): ResultadoDaTentativa {
  if (r.confirmado) return { tentativa, situacao: "passou", onde: null, codigo: null, motivo: null };
  const esperado = ESPERADO[tentativa];
  const ehEsperada = (c: Checagem) => c.item === esperado.onde && c.codigo === esperado.codigo;
  const recusas = r.checagens.filter((c) => !c.ok);
  if (recusas.length === 1 && ehEsperada(recusas[0]!)) {
    return { tentativa, situacao: "barrada", onde: esperado.onde, codigo: esperado.codigo, motivo: null };
  }
  return porRecusa(tentativa, recusas.find((c) => !ehEsperada(c)));
}

type ComMotor = { motor: Pick<Motor, "verificarComprovante"> } & Auxiliares;

function conferir(a: ComMotor, pedido: Pedido, resposta: Resposta) {
  // Registro novo a cada conferência: a recusa não pode vir de "já vi este comprovante".
  return conferenciasDe(a).conferirResposta({ pedido, resposta, motor: a.motor, fontes: a.fontes, nullifiers: criarRegistroEmMemoria() });
}

/** Nenhuma tentativa lança: um erro que escapou vira "nao_testada". */
async function semLancar(tentativa: Tentativa, fazer: () => Promise<ResultadoDaTentativa>): Promise<ResultadoDaTentativa> {
  try {
    return await fazer();
  } catch {
    return naoTestada(tentativa, "ERRO_INESPERADO");
  }
}

/**
 * 1. "Sei a carteira e o saldo, mas não o segredo." Tudo o que é público vai certo (a linha da carteira
 * na foto, o saldo, o caminho, a raiz e o pedido); o segredo é o de demonstração com um número trocado,
 * ou seja, não é o daquele cadeado. O circuito recusa ao gerar. Para contar como "barrada", o controle
 * tem de passar: o comprovante honesto, conferido agora com o mesmo motor e as mesmas fontes, continua
 * confirmado. Sem isso (rede fora do ar, motor parado), "não gerou" não prova nada: "nao_testada".
 */
export function tentarSemOSegredo(cenario: Cenario, a: { motor: Motor } & Auxiliares): Promise<ResultadoDaTentativa> {
  return semLancar("SEM_O_SEGREDO", async () => {
    const outroSegredo = (cenario.entrada.segredo + 1n) % MODULO_BN254;
    let comprovante: Comprovante;
    try {
      comprovante = await a.motor.gerarComprovante({ ...cenario.entrada, segredo: outroSegredo });
    } catch {
      const controle = await conferir(a, cenario.pedido, cenario.resposta);
      if (!controle.confirmado) return porRecusa("SEM_O_SEGREDO", controle.checagens.find((c) => !c.ok));
      return { tentativa: "SEM_O_SEGREDO", situacao: "barrada", onde: "NAO_GEROU", codigo: null, motivo: null };
    }
    // Gerou (não deveria). Confirmado: "passou". Recusado depois de gerar não é a recusa esperada
    // (o circuito deveria ter parado antes): "nao_testada".
    return daConferencia("SEM_O_SEGREDO", await conferir(a, cenario.pedido, montarResposta(comprovante, cenario.foto.snapshotId)));
  });
}

/** 2. "Mudo um pedacinho do comprovante." Um único bit de um byte do meio da prova é trocado. */
export function tentarTrocarUmaLetra(cenario: Cenario, a: ComMotor): Promise<ResultadoDaTentativa> {
  return semLancar("UMA_LETRA_TROCADA", async () => {
    const honesto = respostaParaComprovante(cenario.resposta);
    const prova = Uint8Array.from(honesto.prova);
    const meio = Math.floor(prova.length / 2);
    prova[meio] = prova[meio]! ^ 0x01;
    const adulterada = montarResposta({ prova, publicos: honesto.publicos }, cenario.foto.snapshotId);
    return daConferencia("UMA_LETRA_TROCADA", await conferir(a, cenario.pedido, adulterada));
  });
}

/** 3. "Reaproveito o comprovante em outro pedido." O mesmo motivo e o mesmo valor, feitos por outra pessoa. */
export function tentarEmOutroPedido(cenario: Cenario, a: ComMotor): Promise<ResultadoDaTentativa> {
  return semLancar("OUTRO_PEDIDO", async () => {
    const outro = await criarPedido({
      motivo: cenario.pedido.motivo,
      valorBRL6: BigInt(cenario.pedido.valorBRL6),
      snapshotId: cenario.pedido.snapshotId,
      valor: cenario.valor,
    });
    return daConferencia("OUTRO_PEDIDO", await conferir(a, outro, cenario.resposta));
  });
}

/**
 * 4. "Mudo um saldo na foto pública." A linha do cenário ganha 1.000 cotas, e a raiz é refeita: só
 * passa se a raiz refeita for a que o contrato guarda. Para contar como "barrada", a diferença tem de
 * vir da troca: o contrato tem raiz para a foto e a lista honesta chega nela (o controle).
 */
export function tentarTrocarSaldoNaFoto(cenario: Cenario, a: Auxiliares): Promise<ResultadoDaTentativa> {
  const qual = "SALDO_TROCADO_NA_FOTO";
  return semLancar(qual, async () => {
    const { auditarFoto: auditar } = conferenciasDe(a);
    const folhas = cenario.foto.folhas.map((par, i): [string, string] =>
      i === cenario.entrada.indice ? [par[0], (BigInt(par[1]) + 1_000_000_000n).toString()] : [par[0], par[1]],
    );
    const adulterada = { ...cenario.foto, folhas };
    let publicada: bigint | null;
    try {
      publicada = await a.fontes.raizPublicada(cenario.foto.snapshotId);
    } catch {
      return naoTestada(qual, "REDE", "RAIZ", "FONTE_INDISPONIVEL");
    }
    if (publicada === null || publicada === undefined) return { ...naoTestada(qual, "REDE", "RAIZ", "RAIZ_NAO_PUBLICADA"), raizPublicada: null };

    const auditoria = await auditar({ foto: adulterada, raizPublicada: publicada });
    const raizes = { raizCalculada: auditoria.raizCalculada, raizPublicada: campoParaHex(publicada) };
    if (auditoria.raizBate) return { tentativa: qual, situacao: "passou", onde: null, codigo: null, motivo: null, ...raizes };

    const controle = await auditar({ foto: cenario.foto, raizPublicada: publicada });
    if (!controle.raizBate) return { ...naoTestada(qual, "OUTRA_RECUSA", "RAIZ", "RAIZ_DIFERENTE"), ...raizes };
    return { tentativa: qual, situacao: "barrada", onde: "RAIZ", codigo: "RAIZ_DIFERENTE", motivo: null, ...raizes };
  });
}

