// Segredos dos cadeados das carteiras de teste (seções 4.4 e 5.2). Função pura.
//
// O segredo de cada carteira sai da semente (SETUP_SEGREDO_SEMENTE), do índice de derivação da
// carteira e de um contador de tentativas. O contador sobe quando o `registrar` perde a corrida
// pela impressão (ImpressaoJaUsada, ADR 0023) e quando a carteira troca de cadeado.
//
// Quem conhece a semente refaz todos os segredos: ela fica só no .env. Para a demo saem apenas
// os segredos das carteiras de exemplo, e só depois dos registros confirmados na rede.
import { randomBytes } from "node:crypto";
import { MODULO_BN254 } from "@hacklab/nucleo";
import { keccak256, stringToBytes, type Hex } from "viem";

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

/** 32 algarismos hexadecimais: 128 bits. */
const MINIMO_HEX = 32;

/** O texto é a repetição de um pedaço de até 16 caracteres ("abab...", "0123456789abcdef0123...")? */
function repetitiva(hex: string): boolean {
  if (new Set(hex).size < 8) return true;
  for (let periodo = 1; periodo <= 16 && periodo < hex.length; periodo++) {
    let igual = true;
    for (let i = periodo; i < hex.length && igual; i++) igual = hex[i] === hex[i - periodo];
    if (igual) return true;
  }
  return false;
}

/**
 * Confere a semente antes de qualquer envio. No Anvil basta não ser vazia. Em rede pública, quem
 * adivinha a semente refaz todos os segredos dos cadeados: exige 32 algarismos hexadecimais ou
 * mais (128 bits), sem repetição óbvia. `--gerar-semente` dá uma boa.
 */
export function conferirSemente(semente: string, redePublica: boolean): void {
  if (typeof semente !== "string" || semente.trim() === "") {
    throw new RangeError("a semente dos segredos está vazia (SETUP_SEGREDO_SEMENTE)");
  }
  if (!redePublica) return;
  const hex = semente.trim().replace(/^0x/i, "").toLowerCase();
  if (!/^[0-9a-f]+$/.test(hex) || hex.length < MINIMO_HEX) {
    throw new RangeError(
      `em rede pública, SETUP_SEGREDO_SEMENTE precisa ter pelo menos ${MINIMO_HEX} algarismos hexadecimais (128 bits). ` +
        "Gere uma com: npm run setup -w scripts -- --gerar-semente",
    );
  }
  if (repetitiva(hex)) {
    throw new RangeError("a SETUP_SEGREDO_SEMENTE é repetitiva demais para rede pública. Gere uma com: npm run setup -w scripts -- --gerar-semente");
  }
}

/** Semente nova: 32 bytes aleatórios do sistema, em hexadecimal (64 algarismos). */
export function gerarSemente(): string {
  return randomBytes(32).toString("hex");
}

/**
 * Impressão da semente, para a assinatura do plano: muda quando a semente muda, sem revelá-la.
 * Com a semente de 128 bits exigida em rede pública, não dá para achar a semente pela impressão.
 */
export function impressaoDaSemente(semente: string): Hex {
  return keccak256(stringToBytes(`hacklab-glina-d5/setup/semente/v1|${semente.length}|${semente}`));
}
