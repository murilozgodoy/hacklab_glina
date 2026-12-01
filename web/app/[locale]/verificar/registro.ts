// "Confira você mesmo no registro público": os links que levam cada dado mostrado até a sua
// fonte, no explorador da rede de teste (pedido do Gabriel, 01/12: toda informação leva à sua
// comprovação). Sem isso, "conferido com o registro público" seria só a palavra desta página.
// Funções puras: as telas passam as variáveis públicas do build (ou o cache, na página inicial).
// Dados de desenvolvimento são fictícios e não têm contrato de verdade: nenhum link.
// Só https. Os links abrem o explorador; nenhum leva carteira, segredo ou cadeado (seção 5.2).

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

/** As variáveis públicas do build que montam os links (Next troca cada uma pelo valor no build). */
export type AmbientePublico = {
  NEXT_PUBLIC_CHAIN_ID?: string | undefined;
  NEXT_PUBLIC_EXPLORADOR_URL?: string | undefined;
  NEXT_PUBLIC_CADEADOS_ADDRESS?: string | undefined;
  NEXT_PUBLIC_VALOR_COTA_ADDRESS?: string | undefined;
};

function ambienteDoBuild(): AmbientePublico {
  return {
    NEXT_PUBLIC_CHAIN_ID: process.env.NEXT_PUBLIC_CHAIN_ID,
    NEXT_PUBLIC_EXPLORADOR_URL: process.env.NEXT_PUBLIC_EXPLORADOR_URL,
    NEXT_PUBLIC_CADEADOS_ADDRESS: process.env.NEXT_PUBLIC_CADEADOS_ADDRESS,
    NEXT_PUBLIC_VALOR_COTA_ADDRESS: process.env.NEXT_PUBLIC_VALOR_COTA_ADDRESS,
  };
}

/** Os links das telas /provar e /verificar para uma foto, com as variáveis públicas do build. */
export function linksDaTela(
  origem: EntradaDoRegistro["origem"],
  snapshotId: number | null | undefined,
  txDaFoto: string | undefined,
  ambiente: AmbientePublico = ambienteDoBuild(),
): LinksDoRegistro | null {
  return linksDoRegistro({
    origem,
    chainId: ambiente.NEXT_PUBLIC_CHAIN_ID,
    explorador: ambiente.NEXT_PUBLIC_EXPLORADOR_URL,
    cadeados: ambiente.NEXT_PUBLIC_CADEADOS_ADDRESS?.trim(),
    valorCota: ambiente.NEXT_PUBLIC_VALOR_COTA_ADDRESS?.trim(),
    snapshotId,
    txDaFoto,
  });
}

/**
 * O código publicado e verificado de um contrato (página inicial: as regras do CotaToken).
 * `explorador` e `chainId` vêm do cache; explorador vazio cai no da rede, quando ela é conhecida.
 */
export function linkDoCodigo(e: {
  desenvolvimento: boolean;
  explorador: string | undefined;
  chainId: number | string | undefined;
  contrato: string | undefined;
}): string | null {
  if (e.desenvolvimento || !e.contrato || !ENDERECO.test(e.contrato)) return null;
  const raiz = base(e.explorador, e.chainId === undefined ? undefined : String(e.chainId));
  return raiz ? `${raiz}/address/${e.contrato.toLowerCase()}#code` : null;
}

/** O link "ver registro original" de uma frase: só https, e nunca com dados de desenvolvimento. */
export function linkDeProva(link: string | null | undefined, desenvolvimento: boolean): string | null {
  if (desenvolvimento || !link || !/^https:\/\/[^\s"'<>]+$/i.test(link)) return null;
  return link;
}
