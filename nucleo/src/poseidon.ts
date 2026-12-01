// Poseidon2 do bb.js, o mesmo do circuito (noir-lang/poseidon v0.4.0).
// Conferido em 30/11: Poseidon2(1, 2) é igual nos dois lados (teste em test/poseidon.test.ts).
import { BarretenbergSync } from "@aztec-foundation/bb.js";
import { DOM_IMPRESSAO, DOM_NULLIFIER, MODULO_BN254 } from "./constantes";

let api: Promise<BarretenbergSync> | undefined;
function obterApi(): Promise<BarretenbergSync> {
  api ??= BarretenbergSync.initSingleton().catch((erro: unknown) => {
    // Falha passageira (WASM que não carregou, falta de memória): não fica guardada,
    // a próxima chamada tenta de novo. O bb.js faz o mesmo com o singleton dele.
    api = undefined;
    throw erro;
  });
  return api;
}

export function paraBytes32(valor: bigint): Uint8Array {
  if (valor < 0n || valor >= MODULO_BN254) {
    throw new RangeError(`valor fora do campo BN254: ${valor}`);
  }
  const bytes = new Uint8Array(32);
  let v = valor;
  for (let i = 31; i >= 0; i--) {
    bytes[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return bytes;
}

export function deBytes32(bytes: Uint8Array): bigint {
  let v = 0n;
  for (const b of bytes) v = (v << 8n) | BigInt(b);
  return v;
}

export async function poseidon2(entradas: bigint[]): Promise<bigint> {
  const bb = await obterApi();
  const resposta = bb.poseidon2Hash({ inputs: entradas.map(paraBytes32) });
  return deBytes32(resposta.hash);
}

/** impressao = Poseidon2(DOM_IMPRESSAO, segredo) */
export function impressao(segredo: bigint): Promise<bigint> {
  return poseidon2([DOM_IMPRESSAO, segredo]);
}

/** nullifier = Poseidon2(DOM_NULLIFIER, segredo, desafio) */
export function nullifier(segredo: bigint, desafio: bigint): Promise<bigint> {
  return poseidon2([DOM_NULLIFIER, segredo, desafio]);
}
