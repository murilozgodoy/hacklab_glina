// Cenário fixo do diagnóstico: o mesmo de nucleo/test/comprovante.test.ts (segredos 111, 222 e 333).
// A árvore é montada aqui, nível por nível, como no teste.
import type { EntradaComprovante } from "@hacklab/nucleo";

const PROFUNDIDADE = 8;
const SEGREDOS = [111n, 222n, 333n];
const SALDOS = [150_000_000n, 30_000_000n, 1_200_000_000n];
const MINIMO_60MIL = 1_176_470_589n;
const DESAFIO = 777n;

export async function montarCenario(): Promise<{ entrada: EntradaComprovante; nullifierEsperado: bigint }> {
  const { impressao, nullifier, poseidon2 } = await import("@hacklab/nucleo");

  const folhas = await Promise.all(
    SEGREDOS.map(async (s, i) => poseidon2([await impressao(s), SALDOS[i]!])),
  );
  const z: bigint[] = [0n];
  for (let k = 0; k < PROFUNDIDADE; k++) z.push(await poseidon2([z[k]!, z[k]!]));
  const n0 = await poseidon2([folhas[0]!, folhas[1]!]);
  const n1 = await poseidon2([folhas[2]!, 0n]);
  let raiz = await poseidon2([n0, n1]);
  for (let k = 2; k < PROFUNDIDADE; k++) raiz = await poseidon2([raiz, z[k]!]);
  const caminho = [0n, n0, ...z.slice(2, PROFUNDIDADE)];

  return {
    entrada: {
      segredo: SEGREDOS[2]!,
      saldo: SALDOS[2]!,
      indice: 2,
      caminho,
      raiz,
      minimo: MINIMO_60MIL,
      desafio: DESAFIO,
    },
    nullifierEsperado: await nullifier(SEGREDOS[2]!, DESAFIO),
  };
}
