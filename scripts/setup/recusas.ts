// Motivo de uma recusa (transação minerada com status 0, ou simulação recusada). Funções puras.
//
// Regra do setup: um motivo nunca é adivinhado. Só o seletor do erro, lido da própria rede, diz
// por que uma transação foi recusada; falta de gás é reconhecida pelo gás usado igual ao limite.
import type { Endereco } from "@hacklab/nucleo";
import { seletoresDeErro } from "@hacklab/nucleo/abis";
import type { Hex } from "viem";
import { SELETOR_CARTEIRA_BLOQUEADA } from "./contratos";

/** A transação usou todo o gás do limite: acabou o gás antes de terminar. */
export const SEM_GAS = "SEM_GAS";
/** A recusa não trouxe seletor de erro (ou não foi possível repetir a chamada). */
export const SEM_MOTIVO = "SEM_MOTIVO";

const NOMES: Record<string, string> = { ...seletoresDeErro.cotaToken, ...seletoresDeErro.cadeados, ...seletoresDeErro.valorCota };

/** Nome do erro do contrato a partir dos dados da recusa. Seletor que não é dos nossos contratos fica como está. */
export function nomeDoErro(dados: Hex | null): string {
  if (dados === null || dados.length < 10) return SEM_MOTIVO;
  const seletor = dados.slice(0, 10).toLowerCase();
  return NOMES[seletor] ?? `erro ${seletor}`;
}

/**
 * Motivo da recusa de uma transação minerada com status 0. `dados`: os dados da recusa ao repetir a
 * chamada com eth_call no bloco dela (null se a repetição não trouxe seletor).
 */
export function motivoDaRecusa(e: { gasUsado: bigint; limite: bigint | null; dados: Hex | null }): string {
  if (e.limite !== null && e.gasUsado >= e.limite) return SEM_GAS;
  return nomeDoErro(e.dados);
}

/**
 * Confere que a tentativa foi (ou seria) recusada pelo motivo certo: CarteiraBloqueada com a
 * carteira bloqueada do plano. Qualquer outro resultado é erro com o motivo na mensagem.
 */
export function conferirMotivoDaTentativa(id: string, dados: Hex | null, bloqueada: Endereco, oQue: "simulação" | "transação"): void {
  if (dados === null) {
    throw new Error(`passo ${id}: a ${oQue} não foi recusada pelo contrato (passou, ou acabou o gás), e o esperado era CarteiraBloqueada(${bloqueada}).`);
  }
  const seletor = dados.slice(0, 10).toLowerCase();
  const carteira = `0x${dados.slice(34, 74)}`.toLowerCase();
  if (seletor !== SELETOR_CARTEIRA_BLOQUEADA || carteira !== bloqueada.toLowerCase() || dados.length !== 74) {
    throw new Error(
      `passo ${id}: a ${oQue} foi recusada por outro motivo (${nomeDoErro(dados)}, ${dados.slice(0, 74)}), e o esperado era ` +
        `CarteiraBloqueada(${bloqueada}).`,
    );
  }
}
