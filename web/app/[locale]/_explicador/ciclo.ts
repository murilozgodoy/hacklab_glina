// Parte pura do explicador do ciclo de vida da cota (rota /, seção 3.2).
// Cada passo é ilustrado por uma movimentação REAL dos dados (a mesma que aparece na /cota),
// nunca por um exemplo inventado. Sem dados, o passo fica só com a explicação.
import { unidadesParaCotas, type Endereco } from "@hacklab/nucleo";
import { consultarCarteira, type DadosDaCota, type FraseNaTela } from "../cota/extrato";

export const PASSOS = ["nasce", "muda", "bloqueio", "resgate", "confere"] as const;
export type Passo = (typeof PASSOS)[number];

export type ExemploDoPasso = { carteira: Endereco; frase: FraseNaTela };

/** Que frase ilustra cada passo. "confere" reaproveita a emissão. */
const QUAL: Record<Exclude<Passo, "confere">, (f: FraseNaTela) => boolean> = {
  nasce: (f) => f.chave === "evento.emissao.recebida" && f.selo === "COMPROVADO",
  muda: (f) => f.chave === "evento.transferencia.recebida" && f.selo === "COMPROVADO",
  // Com o motivo: é o que ensina que o motivo é a gestora quem informa (auditoria de 02/12).
  bloqueio: (f) => f.chave === "evento.bloqueio.comMotivo",
  resgate: (f) => f.chave === "evento.resgate.feito" && f.selo === "COMPROVADO",
};

/** A movimentação de uma carteira que ilustra o passo, ou `null` se ela não tem nenhuma desse tipo. */
export function fraseDoPasso(frases: FraseNaTela[], passo: Passo): FraseNaTela | null {
  const achada = frases.find(QUAL[passo === "confere" ? "nasce" : passo]);
  if (achada) return achada;
  // Como em exemplosDoCiclo: sem bloqueio com motivo, qualquer bloqueio da carteira serve.
  return passo === "bloqueio" ? (frases.find((f) => f.chave.startsWith("evento.bloqueio.")) ?? null) : null;
}

/**
 * Procura a primeira frase de cada tipo: primeiro nas carteiras de `primeiro` (as contas de exemplo
 * com nome, na ordem dada), depois nas outras, em ordem de endereço.
 * `dados` nulo (fonte indisponível) devolve todos os passos sem exemplo.
 */
export function exemplosDoCiclo(dados: DadosDaCota | null, hojeISO: string, primeiro: string[] = []): Record<Passo, ExemploDoPasso | null> {
  const achados: Record<Passo, ExemploDoPasso | null> = {
    nasce: null,
    muda: null,
    bloqueio: null,
    resgate: null,
    confere: null,
  };
  if (dados === null) return achados;

  const todas = Object.keys(dados.cache.carteiras).sort() as Endereco[];
  const comNome = primeiro.map((c) => c.toLowerCase()).filter((c) => todas.includes(c as Endereco)) as Endereco[];
  const carteiras = [...comNome, ...todas.filter((c) => !comNome.includes(c))];
  for (const carteira of carteiras) {
    const r = consultarCarteira(dados, carteira, hojeISO);
    if (r.tipo !== "EXTRATO") continue;
    for (const passo of Object.keys(QUAL) as (keyof typeof QUAL)[]) {
      if (achados[passo] !== null) continue;
      const frase = r.extrato.frases.find(QUAL[passo]);
      if (frase) achados[passo] = { carteira, frase };
    }
  }
  // Sem nenhum bloqueio com motivo, qualquer bloqueio serve.
  if (achados.bloqueio === null) {
    for (const carteira of carteiras) {
      const r = consultarCarteira(dados, carteira, hojeISO);
      if (r.tipo !== "EXTRATO") continue;
      const frase = r.extrato.frases.find((f) => f.chave.startsWith("evento.bloqueio."));
      if (frase) {
        achados.bloqueio = { carteira, frase };
        break;
      }
    }
  }
  achados.confere = achados.nasce;
  return achados;
}

/** "100000000" com 6 casas -> { unidades: "100000000", cotas: "100" }: a conta que o explicador mostra. */
export function unidadesDoBruto(valor: string, decimals: number): { unidades: string; cotas: string } | null {
  if (!/^\d+$/.test(valor)) return null;
  return { unidades: valor, cotas: unidadesParaCotas(BigInt(valor), decimals) };
}
