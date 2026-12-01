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

export type Motivo = "ALUGUEL" | "FINANCIAMENTO" | "EMPRESTIMO" | "INVESTIDOR_QUALIFICADO";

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
};

export type ValorPublicado = {
  versao: number;
  dataISO: string;
  precoCotaUSD6: string;
  cambioBRLporUSD6: string;
  corrigido: boolean;
};

export type TentativaRecusada = {
  txHash: Endereco;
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

export type Cache = {
  rede: { chainId: number; nome: string; explorador: string };
  contratos: { cotaToken: Endereco; cadeados: Endereco; valorCota: Endereco };
  blocoInicial: number;
  blocoFinal: number;
  geradoEm: string;
  decimals: number;
  eventos: Evento[];
  carteiras: Record<Endereco, EstadoCarteira>;
  valores: Record<string, ValorPublicado>;
  tentativasRecusadas: TentativaRecusada[];
  anomalias: Anomalia[];
};

export type FraseTraduzida = {
  eventoId: string;
  /** Chave do catálogo de mensagens, ex.: "evento.emissao.recebida" */
  chave: string;
  params: Record<string, string>;
  selo: Selo;
  linkProva: string;
  bruto: { campo: string; valor: string; trecho: string }[];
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
