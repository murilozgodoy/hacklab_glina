// "Tente fraudar": as quatro tentativas que a página /auditar deixa qualquer pessoa fazer. Dono: C (Murilo).
// Roda no Node e no navegador. Nada aqui decide o resultado por conta própria: cada tentativa passa
// pela mesma conferência que as telas usam (o circuito ao gerar, conferirResposta ao conferir, auditarFoto
// na foto), e `barrada` é o que essa conferência respondeu. Se uma fraude passar, sai `barrada: false`.
//
// O cenário é o da demo: um pedido de aluguel de R$ 60 mil, comprovado de verdade com o segredo de
// demonstração de uma carteira de exemplo. As tentativas partem desse comprovante honesto.
import type { Comprovante, EntradaComprovante, Motor } from "./comprovante";
import { conferirFoto, conferirResposta, criarRegistroEmMemoria, type CodigoFalha, type Fontes, type ResultadoConferencia } from "./conferencia";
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

export type ResultadoDaTentativa = {
  tentativa: Tentativa;
  /** true: a fraude foi barrada. false: PASSOU, e isso seria um defeito. */
  barrada: boolean;
  /** Onde parou: o comprovante nem foi gerado, ou qual conferência recusou. `null` se passou. */
  onde: "NAO_GEROU" | "PROVA" | "RAIZ" | "DESAFIO" | "MINIMO" | "NULLIFIER" | null;
  /** O código da recusa na conferência, quando houve. */
  codigo: CodigoFalha | null;
  /** Só na tentativa da foto: a raiz refeita da foto adulterada e a publicada no contrato. */
  raizCalculada?: string;
  raizPublicada?: string | null;
};

function daConferencia(tentativa: Tentativa, r: ResultadoConferencia): ResultadoDaTentativa {
  const recusa = r.checagens.find((c) => !c.ok);
  return { tentativa, barrada: !r.confirmado, onde: r.confirmado ? null : (recusa?.item ?? null), codigo: recusa?.codigo ?? null };
}

function conferir(cenario: Cenario, a: { motor: Pick<Motor, "verificarComprovante">; fontes: Fontes }, pedido: Pedido, resposta: Resposta) {
  // Registro novo a cada conferência: a recusa não pode vir de "já vi este comprovante".
  return conferirResposta({ pedido, resposta, motor: a.motor, fontes: a.fontes, nullifiers: criarRegistroEmMemoria() });
}

/**
 * 1. "Sei a carteira e o saldo, mas não o segredo." Tudo o que é público vai certo (a linha da carteira
 * na foto, o saldo, o caminho, a raiz e o pedido); só o segredo é outro. O circuito recusa ao gerar.
 * Se o motor falhar por outro motivo, o controle (conferir de novo o comprovante honesto) falha e a
 * função lança: "não deu para testar" não pode virar "barrada".
 */
export async function tentarSemOSegredo(cenario: Cenario, a: { motor: Motor; fontes: Fontes }): Promise<ResultadoDaTentativa> {
  const outroSegredo = (cenario.entrada.segredo + 1n) % MODULO_BN254;
  let comprovante: Comprovante;
  try {
    comprovante = await a.motor.gerarComprovante({ ...cenario.entrada, segredo: outroSegredo });
  } catch {
    const motorVivo = await a.motor.verificarComprovante(respostaParaComprovante(cenario.resposta)).catch(() => false);
    if (!motorVivo) throw new Error("o motor do comprovante parou de responder: não deu para testar");
    return { tentativa: "SEM_O_SEGREDO", barrada: true, onde: "NAO_GEROU", codigo: null };
  }
  // Gerou (não deveria): vale o que a conferência disser.
  return daConferencia("SEM_O_SEGREDO", await conferir(cenario, a, cenario.pedido, montarResposta(comprovante, cenario.foto.snapshotId)));
}

/** 2. "Mudo um pedacinho do comprovante." Um único bit de um byte do meio da prova é trocado. */
export async function tentarTrocarUmaLetra(
  cenario: Cenario,
  a: { motor: Pick<Motor, "verificarComprovante">; fontes: Fontes },
): Promise<ResultadoDaTentativa> {
  const honesto = respostaParaComprovante(cenario.resposta);
  const prova = Uint8Array.from(honesto.prova);
  const meio = Math.floor(prova.length / 2);
  prova[meio] = prova[meio]! ^ 0x01;
  const adulterada = montarResposta({ prova, publicos: honesto.publicos }, cenario.foto.snapshotId);
  return daConferencia("UMA_LETRA_TROCADA", await conferir(cenario, a, cenario.pedido, adulterada));
}

/** 3. "Reaproveito o comprovante em outro pedido." O mesmo motivo e o mesmo valor, feitos por outra pessoa. */
export async function tentarEmOutroPedido(
  cenario: Cenario,
  a: { motor: Pick<Motor, "verificarComprovante">; fontes: Fontes },
): Promise<ResultadoDaTentativa> {
  const outro = await criarPedido({
    motivo: cenario.pedido.motivo,
    valorBRL6: BigInt(cenario.pedido.valorBRL6),
    snapshotId: cenario.pedido.snapshotId,
    valor: cenario.valor,
  });
  return daConferencia("OUTRO_PEDIDO", await conferir(cenario, a, outro, cenario.resposta));
}

/**
 * 4. "Mudo um saldo na foto pública." A linha do cenário ganha 1.000 cotas, e a raiz é refeita: só
 * passa se a raiz refeita for a que o contrato guarda.
 */
export async function tentarTrocarSaldoNaFoto(cenario: Cenario, a: { fontes: Fontes }): Promise<ResultadoDaTentativa> {
  const folhas = cenario.foto.folhas.map((par, i): [string, string] =>
    i === cenario.entrada.indice ? [par[0], (BigInt(par[1]) + 1_000_000_000n).toString()] : [par[0], par[1]],
  );
  const adulterada = { ...cenario.foto, folhas };
  const publicada = await a.fontes.raizPublicada(cenario.foto.snapshotId);
  const auditoria = await auditarFoto({ foto: adulterada, raizPublicada: publicada });
  return {
    tentativa: "SALDO_TROCADO_NA_FOTO",
    barrada: !auditoria.raizBate,
    onde: auditoria.raizBate ? null : "RAIZ",
    codigo: auditoria.raizBate ? null : "RAIZ_DIFERENTE",
    raizCalculada: auditoria.raizCalculada,
    raizPublicada: publicada === null ? null : campoParaHex(publicada),
  };
}
