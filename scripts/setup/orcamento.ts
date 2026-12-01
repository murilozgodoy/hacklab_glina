// Orçamento de gás e de moeda de teste do setup. Funções puras.
//
// Desde o hardfork de 06/10/2026 na Sepolia (Glamsterdam, seção 12 do CLAUDE.md), criar conta e
// gravar dado novo ficou muito mais caro: mandar 1 wei para uma conta nova custa ~207 mil de gás,
// e publicar o CotaToken, ~7,2 milhões. Por isso nenhum limite de gás é fixo no código: o executor
// estima cada passo na hora (com margem), e a tabela abaixo serve só para o orçamento ANTES de
// enviar qualquer coisa, quando os contratos ainda nem existem para estimar as chamadas.
//
// A tabela foi medida num Anvil com --hardfork amsterdam (o mais perto da Sepolia; ver o teste
// scripts/test/setup.anvil.test.ts): o maior gás usado de cada tipo de passo no setup inteiro.
// Antes de orçar, o setup calibra a tabela com a estimativa ao vivo de duas transações que dá para
// simular a qualquer momento (publicar o CotaToken e mandar 1 wei a uma conta nova): se a rede
// cobra mais que a tabela, tudo sobe na mesma proporção.
import type { Endereco } from "@hacklab/nucleo";
import { situacaoDoPasso, type Estado } from "./estado";
import type { Passo, Plano } from "./plano";

/** Margem sobre a estimativa: 25%, no máximo 1 milhão de gás. */
export const MARGEM_MAXIMA = 1_000_000n;
export const UM_GWEI = 1_000_000_000n;
/** Teto padrão do preço máximo do gás: 50 gwei. */
export const TETO_DO_GAS_PADRAO = 50n * UM_GWEI;

/** Limite de gás de uma transação (EIP-7825, no Fusaka): 2^24. Nó recusa transação com limite maior. */
export const TETO_POR_TRANSACAO = 16_777_216n;

/** Estimativa com margem de 25% (no máximo MARGEM_MAXIMA), sem passar do limite do bloco nem do teto por transação. */
export function limiteComMargem(estimado: bigint, tetoDoBloco?: bigint): bigint {
  const margem = estimado / 4n > MARGEM_MAXIMA ? MARGEM_MAXIMA : estimado / 4n;
  let limite = estimado + margem;
  if (tetoDoBloco !== undefined && limite > tetoDoBloco) limite = tetoDoBloco;
  return limite > TETO_POR_TRANSACAO ? TETO_POR_TRANSACAO : limite;
}

/** Preço máximo padrão: 3x a taxa-base, no mínimo 1 gwei e no máximo o teto (padrão 50 gwei). */
export function precoMaximoPadrao(taxaBase: bigint, teto: bigint = TETO_DO_GAS_PADRAO): bigint {
  const tres = taxaBase * 3n;
  const minimo = tres < UM_GWEI ? UM_GWEI : tres;
  return minimo > teto ? teto : minimo;
}

export type TipoDeGasto =
  | "publicar:CotaToken"
  | "publicar:Cadeados"
  | "publicar:ValorCota"
  | "fundos"
  | "emitir"
  | "transferir"
  | "resgatar"
  | "bloquear"
  | "desbloquear"
  | "registrar"
  | "trocarCadeado"
  | "publicarValor"
  | "corrigirValor";

/**
 * Maior gás usado por tipo de passo, sem margem, medido no setup inteiro num Anvil 1.10.1 com
 * --hardfork amsterdam (36 carteiras, 01/12/2026). Conta nova e dado novo dominam: `fundos` é mandar
 * moeda a uma conta que não existia; `emitir` e `transferir` contam o pior caso, a primeira cota da
 * carteira. No mesmo Anvil sem --hardfork (regras antigas), o setup inteiro gasta 8,4 milhões; com
 * amsterdam, 38,0 milhões.
 */
export const GAS_MEDIDO: Readonly<Record<TipoDeGasto, bigint>> = {
  "publicar:CotaToken": 7_120_872n,
  "publicar:Cadeados": 4_815_160n,
  "publicar:ValorCota": 7_331_227n,
  fundos: 204_600n,
  emitir: 247_573n,
  transferir: 145_211n,
  resgatar: 48_127n,
  bloquear: 132_309n,
  desbloquear: 25_452n,
  registrar: 238_087n,
  trocarCadeado: 140_390n,
  publicarValor: 579_033n,
  corrigirValor: 589_209n,
};

/** Calibração da tabela pela rede: fator num/den, nunca menor que 1. */
export type Calibracao = { num: bigint; den: bigint };
export const SEM_CALIBRACAO: Calibracao = { num: 1n, den: 1n };

/** Compara o que a rede estima agora com a tabela; fica com a maior razão (nunca abaixo de 1). */
export function calibrar(aoVivo: { publicarCotaToken: bigint | null; fundosContaNova: bigint | null }): Calibracao {
  const razoes: Calibracao[] = [];
  if (aoVivo.publicarCotaToken !== null) razoes.push({ num: aoVivo.publicarCotaToken, den: GAS_MEDIDO["publicar:CotaToken"] });
  if (aoVivo.fundosContaNova !== null) razoes.push({ num: aoVivo.fundosContaNova, den: GAS_MEDIDO.fundos });
  let maior = SEM_CALIBRACAO;
  for (const r of razoes) if (r.num * maior.den > maior.num * r.den) maior = r;
  return maior;
}

/** Limite de gás previsto para um tipo de passo: a tabela calibrada, com a mesma margem do executor. */
export function gasPrevisto(tipo: TipoDeGasto, calibracao: Calibracao = SEM_CALIBRACAO): bigint {
  const base = GAS_MEDIDO[tipo];
  return limiteComMargem((base * calibracao.num + calibracao.den - 1n) / calibracao.den);
}

/** Tipo de gasto de um passo do plano. A tentativa recusada orça como a ação que ela tenta. */
export function tipoDoPasso(p: Passo): TipoDeGasto {
  switch (p.tipo) {
    case "publicar":
      return `publicar:${p.contrato}`;
    case "tentativa":
      return p.acao;
    default:
      return p.tipo;
  }
}

/**
 * Limite de gás fixo da tentativa que precisa ser recusada (a estimativa falha porque ela reverte):
 * o gás previsto da ação que ela tenta, que é mais do que a recusa gasta (o contrato recusa antes de
 * gravar qualquer coisa). O setup confere na simulação, com este mesmo limite, que a recusa é a certa.
 */
export function gasDaTentativa(acao: "transferir" | "emitir" | "resgatar", calibracao: Calibracao = SEM_CALIBRACAO): bigint {
  return gasPrevisto(acao, calibracao);
}

/**
 * Gás que falta, por carteira que assina: os passos do plano que ainda não estão feitos, mais os
 * cadeados de quem ainda não tem (com reserva de um registro a mais, se perder a corrida pela
 * impressão) e a troca de cadeado de quem troca.
 */
export function gasQueFalta(
  plano: Plano,
  estado: Estado,
  extras: { passosDoValor?: readonly Passo[]; calibracao?: Calibracao } = {},
): Map<Endereco, bigint> {
  const calibracao = extras.calibracao ?? SEM_CALIBRACAO;
  const gas = new Map<Endereco, bigint>();
  const somar = (de: Endereco, g: bigint) => gas.set(de, (gas.get(de) ?? 0n) + g);
  for (const p of [...plano.passos.filter((x) => x.fase !== "valor"), ...(extras.passosDoValor ?? [])]) {
    if (situacaoDoPasso(estado, p.id) !== "feito") somar(p.assinante, gasPrevisto(tipoDoPasso(p), calibracao));
  }
  for (const w of plano.carteiras.filter((c) => c.cadeado)) {
    const anotado = estado.cadeados[w.endereco];
    if (anotado === undefined) somar(w.endereco, 2n * gasPrevisto("registrar", calibracao));
    if (w.trocaCadeado && anotado?.trocou !== true) somar(w.endereco, gasPrevisto("trocarCadeado", calibracao));
  }
  return gas;
}

/** Quanto mandar para a carteira: o pior caso dos passos dela, menos o que ela já tem (nunca negativo). */
export function weiQueFalta(e: { gas: bigint; precoMaximo: bigint; saldo: bigint; minimo?: bigint }): bigint {
  let precisa = e.gas * e.precoMaximo;
  if (e.minimo !== undefined && e.minimo > precisa) precisa = e.minimo;
  return precisa > e.saldo ? precisa - e.saldo : 0n;
}

/** wei em ETH, com 18 casas e vírgula. Só para mensagens. */
export function emEth(wei: bigint): string {
  const negativo = wei < 0n;
  const v = negativo ? -wei : wei;
  const decimais = (v % 10n ** 18n).toString().padStart(18, "0").replace(/0+$/, "");
  return `${negativo ? "-" : ""}${v / 10n ** 18n}${decimais.length > 0 ? `,${decimais}` : ""} ETH`;
}
