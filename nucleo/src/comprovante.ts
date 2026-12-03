// Motor do comprovante (seção 6.3 do CLAUDE.md). Dono: B (Nader).
// Roda no Node e no navegador. As telas de /provar e /verificar só chamam estas funções.
import { Noir, type CompiledCircuit } from "@noir-lang/noir_js";
import { Barretenberg, UltraHonkBackend, type BackendOptions } from "@aztec-foundation/bb.js";
import { paraBytes32, deBytes32 } from "./poseidon";
import { MODULO_BN254, PROFUNDIDADE_ARVORE } from "./constantes";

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

const noCampo = (v: unknown): v is bigint => typeof v === "bigint" && v >= 0n && v < MODULO_BN254;

// Vale também para bytes criados em outra janela ou worker, onde "instanceof Uint8Array" dá falso.
const saoBytes = (v: unknown): v is Uint8Array => Object.prototype.toString.call(v) === "[object Uint8Array]";

/**
 * O comprovante chega de fora (link, arquivo). O que nem tem a forma de um comprovante é recusado
 * aqui, sem chegar ao bb: tipos, tamanho da prova e valores dentro do campo.
 */
function temFormaDeComprovante(c: unknown): c is Comprovante {
  if (typeof c !== "object" || c === null) return false;
  const { prova, publicos } = c as Partial<Comprovante>;
  if (!saoBytes(prova) || typeof publicos !== "object" || publicos === null) return false;
  if (![publicos.raiz, publicos.minimo, publicos.desafio, publicos.nullifier].every(noCampo)) return false;
  // A prova é uma lista de elementos do campo, 32 bytes cada.
  if (prova.length === 0 || prova.length % 32 !== 0) return false;
  for (let i = 0; i < prova.length; i += 32) {
    if (deBytes32(prova.subarray(i, i + 32)) >= MODULO_BN254) return false;
  }
  return true;
}

const comoErro = (erro: unknown, prefixo: string) =>
  new Error(`${prefixo}: ${erro instanceof Error ? erro.message : String(erro)}`);

/**
 * Cria o motor. Lança se o circuito for inválido ou se o backend não abrir.
 *
 * verificarComprovante devolve false para comprovante inválido ou malformado, e LANÇA quando não
 * conseguiu verificar (backend que não abre, motor destruído). São respostas diferentes, como
 * zero e erro de consulta: quem chama não pode mostrar "inválido" no segundo caso.
 */
export async function criarMotor(circuito: CompiledCircuit, opcoes?: BackendOptions): Promise<Motor> {
  const noir = new Noir(circuito);
  // Instância do bb em uso. Fica vazia depois de uma falha e é reaberta na chamada seguinte.
  let aberta: { api: Barretenberg; backend: UltraHonkBackend; usada: boolean } | undefined;
  let destruido = false;
  // Uma operação por vez: assim nenhuma instância é fechada com outra chamada no meio do caminho.
  let fila: Promise<unknown> = Promise.resolve();

  async function abrir() {
    if (destruido) throw new Error("motor destruído"); // depois de destruir(), nunca reabre
    if (aberta) return aberta;
    const api = await Barretenberg.new(opcoes);
    let backend: UltraHonkBackend;
    try {
      backend = new UltraHonkBackend(circuito.bytecode, api);
    } catch (erro) {
      // Sem isto o processo (ou worker) do bb ficava aberto, sem ninguém para chamar destruir().
      await api.destroy().catch(() => {});
      throw comoErro(erro, "circuito inválido"); // a biblioteca lança um texto solto, não um Error
    }
    if (destruido) {
      // destruir() chegou enquanto o backend abria.
      await api.destroy().catch(() => {});
      throw new Error("motor destruído");
    }
    aberta = { api, backend, usada: false };
    return aberta;
  }

  async function fechar() {
    const antiga = aberta;
    aberta = undefined;
    await antiga?.api.destroy().catch(() => {});
  }

  function naFila<T>(operacao: () => Promise<T>): Promise<T> {
    if (destruido) return Promise.reject(new Error("motor destruído"));
    const resultado = fila.then(operacao, operacao);
    fila = resultado.catch(() => {});
    return resultado;
  }

  // O noir_js só carregaria os dois módulos dele na primeira prova. Carregados aqui, um motor criado
  // está inteiro no aparelho: no navegador, gerar o comprovante não pede mais nada à rede (02/12).
  await noir.init();
  await abrir();

  return {
    gerarComprovante(e) {
      return naFila(async () => {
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
        const instancia = await abrir();
        instancia.usada = true;
        try {
          const { proof, publicInputs } = await instancia.backend.generateProof(witness);
          // Ordem do circuito: raiz, minimo, desafio e, por último, o retorno (nullifier).
          const [raiz, minimo, desafio, nullifier] = publicInputs.map((p) => BigInt(p));
          return {
            prova: proof,
            publicos: { raiz: raiz!, minimo: minimo!, desafio: desafio!, nullifier: nullifier! },
          };
        } catch (erro) {
          await fechar(); // instância que lançou não é reaproveitada
          throw erro;
        }
      });
    },

    verificarComprovante(c) {
      return naFila(async () => {
        if (!temFormaDeComprovante(c)) return false;
        const { raiz, minimo, desafio, nullifier } = c.publicos;
        const dados = { proof: c.prova, publicInputs: [raiz, minimo, desafio, nullifier].map(hex) };

        // O bb lança para algumas provas malformadas (ponto fora da curva, por exemplo), e no WASM
        // cada exceção gasta a instância: perto da 80ª ela morria e todo comprovante saía como
        // inválido, sem erro (achado da revisão de 30/11). Por isso:
        //  - uma instância que lançou é fechada e nunca mais usada;
        //  - o lançamento só vira "inválido" se veio de uma instância limpa. De uma já usada pode
        //    ser desgaste dela, então a pergunta é refeita a uma nova;
        //  - se a instância nova não abrir, o erro sobe: não conseguir verificar não é "inválido".
        for (;;) {
          const instancia = await abrir();
          const limpa = !instancia.usada;
          instancia.usada = true;
          try {
            return await instancia.backend.verifyProof(dados);
          } catch {
            await fechar();
            if (limpa) return false;
          }
        }
      });
    },

    async destruir() {
      destruido = true;
      await fechar();
    },
  };
}

export { deBytes32 };
