// Contas das carteiras de teste, derivadas da frase SETUP_MNEMONIC (caminho m/44'/60'/0'/0/índice).
// A frase e as chaves ficam só na memória: nada daqui é gravado em arquivo.
import { toHex } from "viem";
import { english, mnemonicToAccount, privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";

const TAMANHOS_VALIDOS = [12, 15, 18, 21, 24];

/**
 * Devolve a função "índice -> conta". A frase passa uma vez só pelo PBKDF2 (a parte lenta);
 * cada índice depois é uma derivação barata.
 */
export function criarDerivador(mnemonico: string): (indice: number) => PrivateKeyAccount {
  const palavras = typeof mnemonico === "string" ? mnemonico.trim().split(/\s+/) : [];
  if (!TAMANHOS_VALIDOS.includes(palavras.length) || palavras.some((p) => !english.includes(p))) {
    throw new Error("a frase das carteiras (SETUP_MNEMONIC) não é uma frase válida de 12 a 24 palavras em inglês");
  }
  let base;
  try {
    base = mnemonicToAccount(palavras.join(" "), { path: "m/44'/60'/0'/0" }).getHdKey();
  } catch (causa) {
    throw new Error("a frase das carteiras (SETUP_MNEMONIC) não é uma frase válida", { cause: causa });
  }
  const contas = new Map<number, PrivateKeyAccount>();
  return (indice: number) => {
    if (!Number.isSafeInteger(indice) || indice < 0) throw new RangeError(`índice de carteira inválido: ${indice}`);
    let conta = contas.get(indice);
    if (conta === undefined) {
      const chave = base.deriveChild(indice).privateKey;
      if (chave === null) throw new Error(`não foi possível derivar a carteira de índice ${indice}`);
      conta = privateKeyToAccount(toHex(chave));
      contas.set(indice, conta);
    }
    return conta;
  };
}
