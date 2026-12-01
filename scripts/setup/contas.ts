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

// Frases que qualquer pessoa conhece: a do Anvil (e do Hardhat), cujas contas têm chave publicada, e a
// do vetor de teste do BIP39. Numa rede pública, robôs esvaziam essas contas na hora e qualquer um
// assinaria como EMISSOR, COMPLIANCE ou investidor.
const FRASES_PUBLICAS = [
  "test test test test test test test test test test test junk",
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
];
const CONTAS_DO_ANVIL = 10;

let enderecosPublicos: { frases: Set<string>; chaves: Set<string> } | undefined;
function publicos(): { frases: Set<string>; chaves: Set<string> } {
  if (enderecosPublicos === undefined) {
    const frases = new Set<string>();
    const chaves = new Set<string>();
    for (const frase of FRASES_PUBLICAS) {
      const derivar = criarDerivador(frase);
      frases.add(derivar(0).address.toLowerCase());
      for (let i = 0; i < CONTAS_DO_ANVIL; i++) chaves.add(derivar(i).address.toLowerCase());
    }
    enderecosPublicos = { frases, chaves };
  }
  return enderecosPublicos;
}

/**
 * Em rede pública, recusa a SETUP_MNEMONIC e a DEPLOYER_PRIVATE_KEY que são públicas (as do Anvil e a
 * do vetor do BIP39). Compara pelos endereços, para pegar a mesma frase com espaços diferentes, e nunca
 * põe a frase ou a chave na mensagem.
 */
export function conferirContasNaoPublicas(mnemonico: string, chaveDoAdmin: `0x${string}`, redePublica: boolean): void {
  if (!redePublica) return;
  const { frases, chaves } = publicos();
  if (frases.has(criarDerivador(mnemonico)(0).address.toLowerCase())) {
    throw new Error(
      "a SETUP_MNEMONIC é uma frase pública (a do Anvil ou a de um exemplo do BIP39): qualquer pessoa assinaria pelas carteiras de teste. " +
        "Gere uma frase nova só para esta rede. Nada foi enviado.",
    );
  }
  if (chaves.has(privateKeyToAccount(chaveDoAdmin.toLowerCase() as `0x${string}`).address.toLowerCase())) {
    throw new Error(
      "a DEPLOYER_PRIVATE_KEY é uma chave pública do Anvil: qualquer pessoa assinaria como ADMIN. " +
        "Use a carteira de publicação com moeda de teste. Nada foi enviado.",
    );
  }
}
