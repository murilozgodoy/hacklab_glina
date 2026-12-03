// Constantes do domínio (seções 4.5, 5.2 e 12 do CLAUDE.md).

export const DECIMALS = 6;
export const PROFUNDIDADE_ARVORE = 8;
export const MAX_FOLHAS = 2 ** PROFUNDIDADE_ARVORE; // 256

/** Código numérico do motivo dentro do desafio (decisão proposta em 30/11, seção 12). */
export const CODIGO_MOTIVO = {
  ALUGUEL: 1n,
  FINANCIAMENTO: 2n,
  EMPRESTIMO: 3n,
  INVESTIDOR_QUALIFICADO: 4n,
  /** "Outros" (02/12): qualquer outro motivo. Os quatro de antes não mudam. */
  OUTRO: 5n,
} as const;

/** Módulo do campo BN254: todo valor que entra no Poseidon2 ou no circuito precisa ser menor. */
export const MODULO_BN254 =
  21888242871839275222246405745257275088548364400416034343698204186575808495617n;

// Constantes de domínio (ADR 0022). Os mesmos valores estão em circuits/src/constantes.nr;
// test/constantes.test.ts falha se os dois lados divergirem. Não mudar depois da primeira foto publicada.
export const DOM_IMPRESSAO = 1n;
export const DOM_NULLIFIER = 2n;
