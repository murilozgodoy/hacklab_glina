// Árvore de Merkle da foto diária, escrita à mão (seção 5.2 do CLAUDE.md, ADRs 0010 e 0022).
//
// Regras (iguais às do circuito em circuits/src/main.nr):
//   - profundidade fixa 8: 256 posições; posição vazia = 0
//   - folha real = Poseidon2(impressao, saldo), ordenadas por impressao (inteiro) nas posições 0..n-1
//   - nó interno = Poseidon2(esquerda, direita)
//   - no nível k, o bit k do índice diz se o nó atual está à direita (1) ou à esquerda (0)
//
// O hash vem só de ./poseidon (ADR 0022): este arquivo não chama o bb.js direto.
// A impressão (Poseidon2(DOM_IMPRESSAO, segredo)) também mora em ./poseidon.

import { MAX_FOLHAS, PROFUNDIDADE_ARVORE } from "./constantes";
import { poseidon2 } from "./poseidon";

const LIMITE_U64 = 2n ** 64n;

function exigirU64(x: bigint, nome: string): void {
  if (x < 0n || x >= LIMITE_U64) throw new RangeError(`${nome} fora de u64: ${x}`);
}

function exigirIndice(indice: number): void {
  if (!Number.isInteger(indice) || indice < 0 || indice >= MAX_FOLHAS) {
    throw new RangeError(`índice fora de 0..${MAX_FOLHAS - 1}: ${indice}`);
  }
}

/** folha = Poseidon2(impressao, saldo). O saldo é u64, como no circuito. A impressão é conferida pelo poseidon2. */
export async function folha(impressaoDaFolha: bigint, saldo: bigint): Promise<bigint> {
  exigirU64(saldo, "saldo");
  return poseidon2([impressaoDaFolha, saldo]);
}

export type EntradaFolha = { impressao: bigint; saldo: bigint };

export type Arvore = {
  /** niveis[0] são as 256 folhas; niveis[8] é [raiz]. */
  niveis: bigint[][];
  /** Entradas reais, na ordem das posições (por impressao crescente). */
  entradas: EntradaFolha[];
};

/**
 * Monta a árvore completa de profundidade 8.
 * Recusa mais de 256 folhas, impressão repetida, impressão fora do campo e saldo fora de u64.
 * Uma entrada inválida recusa a foto inteira: quem chama (o snapshot) decide o que fazer com ela.
 */
export async function montarArvore(entradas: readonly EntradaFolha[]): Promise<Arvore> {
  if (entradas.length > MAX_FOLHAS) {
    throw new RangeError(`a foto tem ${entradas.length} cadeados; o máximo é ${MAX_FOLHAS}`);
  }
  const ordenadas = [...entradas].sort((a, b) => (a.impressao < b.impressao ? -1 : a.impressao > b.impressao ? 1 : 0));
  for (let i = 1; i < ordenadas.length; i++) {
    if (ordenadas[i]!.impressao === ordenadas[i - 1]!.impressao) {
      throw new Error(`impressao repetida na foto: ${ordenadas[i]!.impressao}`);
    }
  }

  const folhas: bigint[] = new Array<bigint>(MAX_FOLHAS).fill(0n);
  for (let i = 0; i < ordenadas.length; i++) {
    folhas[i] = await folha(ordenadas[i]!.impressao, ordenadas[i]!.saldo);
  }

  const niveis: bigint[][] = [folhas];
  for (let k = 0; k < PROFUNDIDADE_ARVORE; k++) {
    const abaixo = niveis[k]!;
    const acima: bigint[] = [];
    for (let i = 0; i < abaixo.length; i += 2) acima.push(await poseidon2([abaixo[i]!, abaixo[i + 1]!]));
    niveis.push(acima);
  }
  return { niveis, entradas: ordenadas };
}

export function raiz(arvore: Arvore): bigint {
  return arvore.niveis[PROFUNDIDADE_ARVORE]![0]!;
}

/** Posição (0..n-1) da impressão na foto. Recusa impressão ausente. */
export function posicao(arvore: Arvore, impressaoProcurada: bigint): number {
  const i = arvore.entradas.findIndex((e) => e.impressao === impressaoProcurada);
  if (i < 0) throw new Error("impressao não está nesta foto");
  return i;
}

/** Os 8 irmãos, do nível da folha até logo abaixo da raiz. É o `caminho[8]` do circuito. */
export function caminho(arvore: Arvore, indice: number): bigint[] {
  exigirIndice(indice);
  const irmaos: bigint[] = [];
  for (let k = 0; k < PROFUNDIDADE_ARVORE; k++) {
    irmaos.push(arvore.niveis[k]![(indice >> k) ^ 1]!);
  }
  return irmaos;
}

/** Sobe da folha até a raiz pelo caminho, como o circuito faz (raiz_pelo_caminho em main.nr). */
export async function raizPeloCaminho(folhaInicial: bigint, indice: number, irmaos: readonly bigint[]): Promise<bigint> {
  exigirIndice(indice);
  if (irmaos.length !== PROFUNDIDADE_ARVORE) throw new RangeError(`o caminho precisa de ${PROFUNDIDADE_ARVORE} irmãos`);
  let no = folhaInicial;
  for (let k = 0; k < PROFUNDIDADE_ARVORE; k++) {
    const irmao = irmaos[k]!;
    no = (indice >> k) & 1 ? await poseidon2([irmao, no]) : await poseidon2([no, irmao]);
  }
  return no;
}
