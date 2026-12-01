// Segredos dos cadeados das carteiras de teste (seções 4.4 e 5.2). Função pura.
//
// O segredo de cada carteira sai da semente (SETUP_SEGREDO_SEMENTE), do índice de derivação da
// carteira e de um contador de tentativas. O contador sobe quando o `registrar` perde a corrida
// pela impressão (ImpressaoJaUsada, ADR 0023) e quando a carteira troca de cadeado.
//
// Quem conhece a semente refaz todos os segredos: ela fica só no .env. Para a demo saem apenas
// os segredos das carteiras de exemplo, e só depois dos registros confirmados na rede.
import { MODULO_BN254 } from "@hacklab/nucleo";
import { keccak256, stringToBytes } from "viem";

const DOMINIO = "hacklab-glina-d5/setup/segredo-do-cadeado/v1";

function inteiroNaoNegativo(valor: number, nome: string): void {
  if (!Number.isSafeInteger(valor) || valor < 0) throw new RangeError(`${nome} precisa ser um inteiro não negativo: ${valor}`);
}

/**
 * Segredo do cadeado: um elemento do campo BN254, diferente de zero.
 * keccak256 do texto "domínio | tamanho da semente | semente | índice | tentativa", reduzido ao campo.
 * O tamanho da semente entra no texto para duas sementes diferentes nunca darem o mesmo texto.
 */
export function derivarSegredo(semente: string, indice: number, tentativa: number): bigint {
  if (typeof semente !== "string" || semente.trim() === "") {
    throw new RangeError("a semente dos segredos está vazia (SETUP_SEGREDO_SEMENTE)");
  }
  inteiroNaoNegativo(indice, "o índice da carteira");
  inteiroNaoNegativo(tentativa, "o número da tentativa");
  const texto = `${DOMINIO}|${semente.length}|${semente}|${indice}|${tentativa}`;
  const segredo = BigInt(keccak256(stringToBytes(texto))) % MODULO_BN254;
  // Zero não é um segredo aceitável. A chance de cair aqui é de 1 em 2^254.
  return segredo === 0n ? 1n : segredo;
}
