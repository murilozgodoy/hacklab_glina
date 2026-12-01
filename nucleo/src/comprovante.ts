// Motor do comprovante (seção 6.3 do CLAUDE.md). Dono: B (Nader).
// Roda no Node e no navegador. As telas de /provar e /verificar só chamam estas funções.
import { Noir, type CompiledCircuit } from "@noir-lang/noir_js";
import { Barretenberg, UltraHonkBackend, type BackendOptions } from "@aztec-foundation/bb.js";
import { paraBytes32, deBytes32 } from "./poseidon";
import { PROFUNDIDADE_ARVORE } from "./constantes";

/** Tudo o que o investidor sabe. Nada disto sai do aparelho dele. */
export type EntradaComprovante = {
  segredo: bigint;
  saldo: bigint;
  indice: number;
  caminho: bigint[];
  raiz: bigint;
  minimo: bigint;
  desafio: bigint;
};

/** O que viaja até quem verifica. */
export type Comprovante = {
  prova: Uint8Array;
  publicos: { raiz: bigint; minimo: bigint; desafio: bigint; nullifier: bigint };
};

export type Motor = {
  gerarComprovante(entrada: EntradaComprovante): Promise<Comprovante>;
  verificarComprovante(comprovante: Comprovante): Promise<boolean>;
  destruir(): Promise<void>;
};

const LIMITE_U64 = 2n ** 64n;

function hex(valor: bigint): string {
  return "0x" + Array.from(paraBytes32(valor), (b) => b.toString(16).padStart(2, "0")).join("");
}

function validar(e: EntradaComprovante) {
  if (e.saldo < 0n || e.saldo >= LIMITE_U64) throw new RangeError("saldo fora de u64");
  if (e.minimo < 0n || e.minimo >= LIMITE_U64) throw new RangeError("mínimo fora de u64");
  if (!Number.isInteger(e.indice) || e.indice < 0 || e.indice >= 2 ** PROFUNDIDADE_ARVORE) {
    throw new RangeError("índice fora da árvore");
  }
  if (e.caminho.length !== PROFUNDIDADE_ARVORE) throw new RangeError("caminho com tamanho errado");
}

export async function criarMotor(circuito: CompiledCircuit, opcoes?: BackendOptions): Promise<Motor> {
  const api = await Barretenberg.new(opcoes);
  const noir = new Noir(circuito);
  const backend = new UltraHonkBackend(circuito.bytecode, api);

  return {
    async gerarComprovante(e) {
      validar(e);
      // Valores fora do campo BN254 são recusados por paraBytes32 (dentro de hex).
      const { witness } = await noir.execute({
        segredo: hex(e.segredo),
        saldo: e.saldo.toString(),
        indice: e.indice.toString(),
        caminho: e.caminho.map(hex),
        raiz: hex(e.raiz),
        minimo: e.minimo.toString(),
        desafio: hex(e.desafio),
      });
      const { proof, publicInputs } = await backend.generateProof(witness);
      // Ordem do circuito: raiz, minimo, desafio e, por último, o retorno (nullifier).
      const [raiz, minimo, desafio, nullifier] = publicInputs.map((p) => BigInt(p));
      return {
        prova: proof,
        publicos: { raiz: raiz!, minimo: minimo!, desafio: desafio!, nullifier: nullifier! },
      };
    },

    async verificarComprovante({ prova, publicos }) {
      try {
        const publicInputs = [publicos.raiz, publicos.minimo, publicos.desafio, publicos.nullifier].map(hex);
        return await backend.verifyProof({ proof: prova, publicInputs });
      } catch {
        // Prova malformada ou valor fora do campo: não é válida.
        return false;
      }
    },

    async destruir() {
      await api.destroy();
    },
  };
}

export { deBytes32 };
