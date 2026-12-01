// "Confira você mesmo no registro público": os links que levam quem recebe o comprovante até a
// fonte do resultado, no explorador da rede de teste. Sem isso, "conferido com o registro público"
// seria só a palavra desta página. Função pura: a tela passa as variáveis públicas do build.
// Dados de desenvolvimento são fictícios e não têm contrato de verdade: nenhum link.

const EXPLORADOR_DA_REDE: Record<string, string> = {
  "11155111": "https://sepolia.etherscan.io",
  "84532": "https://sepolia.basescan.org",
};

export type EntradaDoRegistro = {
  origem: "rede" | "desenvolvimento" | null;
  chainId: string | undefined;
  /** NEXT_PUBLIC_EXPLORADOR_URL. Opcional: sem ela, vale o explorador conhecido da rede. */
  explorador: string | undefined;
  cadeados: string | undefined;
  valorCota: string | undefined;
  snapshotId: number | null | undefined;
  /** Hash da transação que publicou a raiz da foto, quando a foto pública o traz. */
  txDaFoto?: string | undefined;
};

export type LinksDoRegistro = {
  /** A foto gravada no contrato Cadeados: a transação, ou a lista de eventos. */
  foto: string;
  /** Preço e câmbio publicados no ValorCota, com as correções: a lista de eventos. */
  preco: string;
  /** O código verificado do contrato da foto. */
  codigo: string;
  /** A foto pública inteira, servida pelo próprio site. */
  arquivoDaFoto: string;
};

const ENDERECO = /^0x[0-9a-fA-F]{40}$/;
const HASH = /^0x[0-9a-fA-F]{64}$/;

function base(explorador: string | undefined, chainId: string | undefined): string | null {
  const informado = explorador?.trim().replace(/\/+$/, "");
  if (informado && /^https:\/\/[^\s/]+(\/[^\s]*)?$/i.test(informado)) return informado;
  return EXPLORADOR_DA_REDE[chainId?.trim() ?? ""] ?? null;
}

export function linksDoRegistro(e: EntradaDoRegistro): LinksDoRegistro | null {
  if (e.origem !== "rede") return null;
  const raiz = base(e.explorador, e.chainId);
  const id = e.snapshotId;
  if (!raiz || !e.cadeados || !ENDERECO.test(e.cadeados) || !e.valorCota || !ENDERECO.test(e.valorCota)) return null;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1) return null;
  const cadeados = e.cadeados.toLowerCase();
  const valorCota = e.valorCota.toLowerCase();
  return {
    foto: e.txDaFoto && HASH.test(e.txDaFoto) ? `${raiz}/tx/${e.txDaFoto.toLowerCase()}` : `${raiz}/address/${cadeados}#events`,
    preco: `${raiz}/address/${valorCota}#events`,
    codigo: `${raiz}/address/${cadeados}#code`,
    arquivoDaFoto: `/fotos/${id}.json`,
  };
}

/** O `txRaiz` da foto pública (seção 6.3, opcional), só se for um hash de transação. */
export function txDaFotoPublica(foto: unknown): string | undefined {
  if (typeof foto !== "object" || foto === null || Array.isArray(foto)) return undefined;
  const tx = (foto as { txRaiz?: unknown }).txRaiz;
  return typeof tx === "string" && HASH.test(tx) ? tx : undefined;
}
