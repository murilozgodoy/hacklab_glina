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
} as const;

// DOM_IMPRESSAO e DOM_NULLIFIER: gerados por script para TS e Noir (seção 5.2). A definir.
