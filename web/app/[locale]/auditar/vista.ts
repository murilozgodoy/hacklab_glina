// Página /auditar: o que cada tentativa de fraude mostra. Função pura, testada em web/test/auditar.
// Revisão de 01/12: "Barrada" só aparece quando o núcleo diz "barrada" (a recusa esperada para aquela
// tentativa). "passou" mostra o aviso de defeito. "nao_testada" (rede, motor, erro) diz que não deu
// para testar, com o motivo em linguagem simples, e oferece tentar de novo. Nenhum texto fixo: só chaves
// do catálogo `auditar`.
import type { MotivoNaoTestada, ResultadoDaTentativa, SituacaoDaTentativa, Tentativa } from "@hacklab/nucleo";

export type VistaDaTentativa = {
  situacao: SituacaoDaTentativa;
  /** Chave da frase em negrito. */
  titulo: string;
  /** Chave da explicação ao lado, ou null. */
  detalhe: string | null;
  /** O botão da tentativa vira "Tentar de novo". */
  tentarDeNovo: boolean;
  /** Valor de data-barrada, que os roteiros de navegador leem. */
  dataBarrada: "sim" | "nao" | "nao_testada";
};

export function vistaDaTentativa(r: ResultadoDaTentativa): VistaDaTentativa {
  const qual: Tentativa = r.tentativa;
  if (r.situacao === "barrada") {
    return { situacao: "barrada", titulo: "fraude.barrada", detalhe: `tentativa.${qual}.resultado`, tentarDeNovo: false, dataBarrada: "sim" };
  }
  if (r.situacao === "passou") {
    return { situacao: "passou", titulo: "fraude.passou", detalhe: null, tentarDeNovo: false, dataBarrada: "nao" };
  }
  const motivo: MotivoNaoTestada = r.motivo ?? "ERRO_INESPERADO";
  return { situacao: "nao_testada", titulo: "fraude.naoTestada", detalhe: `fraude.motivo.${motivo}`, tentarDeNovo: true, dataBarrada: "nao_testada" };
}

type Traduzir = (chave: string, valores?: Record<string, string | number>) => string;

/** O texto da vista, já traduzido (o componente só desenha). */
export function textoDaTentativa(t: Traduzir, v: VistaDaTentativa): { titulo: string; detalhe: string | null } {
  return { titulo: t(v.titulo), detalhe: v.detalhe === null ? null : t(v.detalhe) };
}

export type Placar = { feitas: number; barradas: number; passaram: number; naoTestadas: number };

export function placarDasTentativas(resultados: readonly ResultadoDaTentativa[]): Placar {
  const contar = (s: SituacaoDaTentativa) => resultados.filter((r) => r.situacao === s).length;
  return { feitas: resultados.length, barradas: contar("barrada"), passaram: contar("passou"), naoTestadas: contar("nao_testada") };
}
