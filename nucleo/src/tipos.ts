// Tipos compartilhados entre indexador, snapshot e site.
// Fonte: seções 6.2 e 6.3 do CLAUDE.md. Mudou aqui, muda lá (e avisa o time).
// Quantidades e valores sempre em texto, em unidades mínimas. Nunca ponto flutuante.

export type TipoEvento = "EMISSAO" | "TRANSFERENCIA" | "BLOQUEIO" | "DESBLOQUEIO" | "RESGATE";

export type Selo = "COMPROVADO" | "INFORMADO" | "NAO_CONFIRMADO";

export type TipoAnomalia =
  | "EMISSAO_SEM_REFERENCIA"
  | "ORIGEM_DESCONHECIDA"
  | "DESTINO_SEM_CADASTRO"
  | "TENTATIVA_COM_BLOQUEIO"
  | "SALDO_DIVERGENTE"
  | "EVENTO_DUPLICADO"
  | "VALOR_DESATUALIZADO";

export type Motivo = "ALUGUEL" | "FINANCIAMENTO" | "EMPRESTIMO" | "INVESTIDOR_QUALIFICADO" | "OUTRO";

export type Endereco = `0x${string}`;

export type Evento = {
  /** `txHash:logIndex` */
  id: string;
  tipo: TipoEvento;
  bloco: number;
  logIndex: number;
  timestamp: number;
  txHash: Endereco;
  de: Endereco | null;
  para: Endereco | null;
  quantidade: string;
  extra?: Record<string, string>;
};

export type EstadoCarteira = {
  saldoOnChain: string;
  saldoReconstruido: string;
  consistente: boolean;
  bloqueada: boolean;
  impressao: Endereco | null;
  /**
   * Só quando o cache conhece a AprovacaoGestora (ADR 0028): o cadeado está aprovado pela gestora e
   * não foi revogado. Ausente: cache sem esse contrato (a foto não filtra por aprovação).
   */
  aprovada?: boolean;
};

export type ValorPublicado = {
  versao: number;
  dataISO: string;
  precoCotaUSD6: string;
  cambioBRLporUSD6: string;
  corrigido: boolean;
  /**
   * Opcional: motivo da correção que criou esta versão, como a gestora escreveu no contrato
   * (`ValorCota.motivoDe`). Só existe quando `corrigido` é verdadeiro. É texto informado pela
   * gestora: a tela mostra com o selo 🟡, escapado e cortado.
   */
  motivo?: string;
};

/**
 * Transação recusada por bloqueio: fica no bloco com status 0 e sem nenhum evento, então a
 * leitura de logs não a encontra. Quem grava é o script de setup, na hora do envio (seção 6.2).
 */
export type TentativaRecusada = {
  txHash: Endereco;
  /** Bloco e hora em que a transação recusada entrou: põem a tentativa no lugar certo da linha do tempo. */
  bloco: number;
  timestamp: number;
  /** Quem tentou enviar e quem receberia. `null` ou o endereço zero: emissão ou resgate. */
  de: Endereco | null;
  para: Endereco | null;
  /** Unidades mínimas, em texto. */
  quantidade: string;
  /** Sempre a carteira BLOQUEADA: pode ser `de` ou `para`, porque o bloqueio vale nos dois sentidos. */
  carteira: Endereco;
  motivo: "CARTEIRA_BLOQUEADA";
  fonte: string;
};

export type Anomalia = {
  id: string;
  tipo: TipoAnomalia;
  eventoId?: string;
  carteira?: Endereco;
  detalhe: string;
};

/**
 * Quem pode mexer nas cotas: carteiras com cada papel do CotaToken (seção 3.2 e ADR 0023).
 * ADMIN administra os papéis, EMISSOR emite cotas, COMPLIANCE bloqueia e desbloqueia.
 */
export type Papeis = {
  ADMIN: Endereco[];
  EMISSOR: Endereco[];
  COMPLIANCE: Endereco[];
};

/**
 * Uma publicação ou correção do valor da cota no ValorCota (eventos ValorPublicado e ValorCorrigido),
 * para o histórico do oráculo e a linha do tempo (seção 6.2, campo opcional `historicoValor`).
 * É informação da gestora: na tela, selo INFORMADO. Valores com 6 casas, em texto.
 */
export type EventoDeValor = {
  /** `txHash:logIndex`, como nos outros eventos. */
  id: string;
  tipo: "PUBLICADO" | "CORRIGIDO";
  snapshotId: number;
  /** 1 na publicação; sobe a cada correção. */
  versao: number;
  /** Dia (em Brasília) do bloco da foto, AAAA-MM-DD. Na correção, o da publicação daquela foto. */
  dataISO: string;
  precoCotaUSD6: string;
  cambioBRLporUSD6: string;
  /** Motivo da correção, texto livre da gestora. `null` na publicação. */
  motivo: string | null;
  bloco: number;
  logIndex: number;
  timestamp: number;
  txHash: Endereco;
};

export type Cache = {
  rede: { chainId: number; nome: string; explorador: string };
  contratos: { cotaToken: Endereco; cadeados: Endereco; valorCota: Endereco; /** AprovacaoGestora (ADR 0028), opcional. */ aprovacao?: Endereco };
  blocoInicial: number;
  blocoFinal: number;
  geradoEm: string;
  decimals: number;
  eventos: Evento[];
  carteiras: Record<Endereco, EstadoCarteira>;
  valores: Record<string, ValorPublicado>;
  tentativasRecusadas: TentativaRecusada[];
  anomalias: Anomalia[];
  /** Opcional: só existe em cache gerado pelo indexador a partir da rede. */
  papeis?: Papeis;
  /** Opcional: publicações e correções do valor da cota, em ordem de bloco e logIndex. */
  historicoValor?: EventoDeValor[];
};

/**
 * Parte da frase com selo próprio (ADR 0014). O fato que o contrato garante fica na frase
 * principal; o que a gestora informou (motivo de um bloqueio, referência de pagamento) ou o que
 * ficou faltando vem aqui, cada parte com a sua chave de catálogo, os seus parâmetros e o seu selo.
 */
export type ComplementoDaFrase = {
  chave: string;
  params: Record<string, string>;
  selo: Selo;
};

export type FraseTraduzida = {
  eventoId: string;
  /** Chave do catálogo de mensagens, ex.: "evento.emissao.recebida" */
  chave: string;
  params: Record<string, string>;
  selo: Selo;
  linkProva: string;
  bruto: { campo: string; valor: string; trecho: string }[];
  /** Opcional: só existe quando a frase tem alguma parte com selo diferente do fato principal. */
  complementos?: ComplementoDaFrase[];
};

export type Foto = {
  snapshotId: number;
  bloco: number;
  dataISO: string;
  profundidade: 8;
  /** [impressao, saldo], ordenadas por impressao */
  folhas: [string, string][];
};

export type Pedido = {
  motivo: Motivo;
  valorBRL6: string;
  snapshotId: number;
  versaoValor: number;
  aleatorio: string;
  minimo: string;
  desafio: string;
};

export type Resposta = {
  versaoCircuito: string;
  snapshotId: number;
  raiz: string;
  minimo: string;
  desafio: string;
  nullifier: string;
  prova: string;
};
