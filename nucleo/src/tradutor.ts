// Tradutor: eventos -> frases da linha do tempo de UMA carteira (seções 4.1, 4.9 e 6.2).
// Devolve chave de mensagem + parâmetros, nunca a frase pronta: o texto mora nos catálogos
// (pt, en, es) e os números e as datas são formatados pelo site com Intl.
import { DECIMALS } from "./constantes";
import { valorEmBRL6 } from "./conversao";
import {
  ENDERECO_ZERO,
  enderecoOuNull,
  montarMovimentos,
  normalizarEndereco,
  temReferencia,
  type Movimento,
} from "./movimentos";
import type {
  ComplementoDaFrase,
  Endereco,
  Evento,
  EventoDeValor,
  FraseTraduzida,
  Selo,
  TentativaRecusada,
} from "./tipos";

/** Todas as chaves que o tradutor pode devolver. Cada uma precisa existir nos catálogos. */
export const CHAVES = {
  EMISSAO_RECEBIDA: "evento.emissao.recebida",
  EMISSAO_SEM_REFERENCIA: "evento.emissao.semReferencia",
  EMISSAO_SEM_MOVIMENTACAO: "evento.emissao.semMovimentacao",
  TRANSFERENCIA_ENVIADA: "evento.transferencia.enviada",
  TRANSFERENCIA_RECEBIDA: "evento.transferencia.recebida",
  TRANSFERENCIA_PARA_SI_MESMA: "evento.transferencia.paraSiMesma",
  BLOQUEIO_COM_MOTIVO: "evento.bloqueio.comMotivo",
  BLOQUEIO_SEM_MOTIVO: "evento.bloqueio.semMotivo",
  DESBLOQUEIO: "evento.desbloqueio.feito",
  RESGATE: "evento.resgate.feito",
  RESGATE_SEM_MOVIMENTACAO: "evento.resgate.semMovimentacao",
  // Tentativas recusadas por bloqueio (não deixam evento; vêm da lista do script de setup)
  TENTATIVA_SUA_CARTEIRA_BLOQUEADA: "evento.tentativa.suaCarteiraBloqueada",
  TENTATIVA_DESTINO_BLOQUEADO: "evento.tentativa.destinoBloqueado",
  TENTATIVA_RECEBIMENTO_RECUSADO: "evento.tentativa.recebimentoRecusado",
  TENTATIVA_ORIGEM_BLOQUEADA: "evento.tentativa.origemBloqueada",
  TENTATIVA_EMISSAO_RECUSADA: "evento.tentativa.emissaoRecusada",
  TENTATIVA_RESGATE_RECUSADO: "evento.tentativa.resgateRecusado",
  // Valor da cota publicado ou corrigido pela gestora (ValorCota; vem de `cache.historicoValor`)
  VALOR_PUBLICADO: "evento.valor.publicado",
  VALOR_CORRIGIDO: "evento.valor.corrigido",
  // A posição valia menos de R$ 1: a frase diz "menos de R$ 1", e não "cerca de R$ 0".
  VALOR_PUBLICADO_MENOS_DE_UM_REAL: "evento.valor.publicadoMenosDeUmReal",
  VALOR_CORRIGIDO_MENOS_DE_UM_REAL: "evento.valor.corrigidoMenosDeUmReal",
} as const;

/**
 * Chaves dos complementos: partes da frase com selo próprio (ADR 0014).
 * A frase principal diz o fato que o contrato garante; o complemento diz o que a gestora
 * informou (🟡) ou o que ficou faltando (⚠️).
 */
export const CHAVES_DE_COMPLEMENTO = {
  REFERENCIA_INFORMADA: "evento.complemento.referenciaInformada",
  REFERENCIA_AUSENTE: "evento.complemento.referenciaAusente",
  MOTIVO_DO_BLOQUEIO: "evento.complemento.motivoDoBloqueio",
  MOTIVO_AUSENTE: "evento.complemento.motivoAusente",
  MOTIVO_DA_CORRECAO: "evento.complemento.motivoDaCorrecao",
  // Variação do valor da posição desde a foto anterior, só pelo preço e pelo câmbio publicados (🟡)
  VARIACAO_MAIOR: "evento.complemento.variacaoMaior",
  VARIACAO_MENOR: "evento.complemento.variacaoMenor",
  VARIACAO_IGUAL: "evento.complemento.variacaoIgual",
  VARIACAO_MENOS_DE_UM_REAL: "evento.complemento.variacaoMenosDeUmReal",
} as const;

/** Quanto o valor de uma posição mudou de um preço publicado para outro, sem contar movimentações. */
export type VariacaoDoValor = {
  direcao: "MAIS" | "MENOS" | "IGUAL";
  /** Tamanho da diferença em reais inteiros, arredondado para baixo, escrito com 6 casas ("531000000" = R$ 531). */
  brl6: string;
  /** Diferença diferente de zero, mas de menos de R$ 1: a frase não diz "cerca de R$ 0". */
  menosDeUmReal: boolean;
};

type PrecoECambio = { precoCotaUSD6: bigint; cambioBRLporUSD6: bigint };

/**
 * Variação do valor de `unidades` cotas só pelo efeito do preço e do câmbio:
 * unidades x (preço novo x câmbio novo - preço anterior x câmbio anterior), em BigInt.
 * Preço e câmbio têm 6 casas e a cota tem `decimals`: divide por 10^(decimals + 12) para chegar
 * a reais, e o tamanho da diferença é arredondado para baixo (nunca exagera, nos dois sentidos).
 */
export function variacaoDoValor(
  unidades: bigint,
  anterior: PrecoECambio,
  novo: PrecoECambio,
  decimals: number = DECIMALS,
): VariacaoDoValor {
  const diferenca =
    unidades * (novo.precoCotaUSD6 * novo.cambioBRLporUSD6 - anterior.precoCotaUSD6 * anterior.cambioBRLporUSD6);
  if (diferenca === 0n) return { direcao: "IGUAL", brl6: "0", menosDeUmReal: false };
  const tamanho = diferenca < 0n ? -diferenca : diferenca;
  const reais = tamanho / 10n ** BigInt(decimals + 12);
  return {
    direcao: diferenca > 0n ? "MAIS" : "MENOS",
    brl6: (reais * 1_000_000n).toString(),
    menosDeUmReal: reais === 0n,
  };
}

/** Complemento 🟡 com a variação da posição desde a versão que valia da foto anterior. */
function complementoDaVariacao(
  saldo: bigint,
  anterior: EventoDeValor,
  novo: EventoDeValor,
  decimals: number,
): ComplementoDaFrase {
  const v = variacaoDoValor(
    saldo,
    { precoCotaUSD6: BigInt(anterior.precoCotaUSD6), cambioBRLporUSD6: BigInt(anterior.cambioBRLporUSD6) },
    { precoCotaUSD6: BigInt(novo.precoCotaUSD6), cambioBRLporUSD6: BigInt(novo.cambioBRLporUSD6) },
    decimals,
  );
  const dataFotoAnterior = anterior.dataISO;
  if (v.direcao === "IGUAL") return { chave: CHAVES_DE_COMPLEMENTO.VARIACAO_IGUAL, params: { dataFotoAnterior }, selo: "INFORMADO" };
  if (v.menosDeUmReal) {
    return { chave: CHAVES_DE_COMPLEMENTO.VARIACAO_MENOS_DE_UM_REAL, params: { dataFotoAnterior }, selo: "INFORMADO" };
  }
  return {
    chave: v.direcao === "MAIS" ? CHAVES_DE_COMPLEMENTO.VARIACAO_MAIOR : CHAVES_DE_COMPLEMENTO.VARIACAO_MENOR,
    params: { variacao: v.brl6, dataFotoAnterior },
    selo: "INFORMADO",
  };
}

export type ContextoTraducao = {
  /** A carteira dona do extrato: é o "você" das frases. */
  carteira: string;
  /** Endereço do explorador, ex.: "https://sepolia.etherscan.io". */
  explorador: string;
  /** Casas decimais da cota. Padrão: 6. */
  decimals?: number;
  /**
   * Tentativas recusadas por bloqueio (`cache.tentativasRecusadas`). Entram na linha do tempo
   * pelo bloco, com o selo INFORMADO: a página não as descobre sozinha, quem informa é a lista
   * publicada pelo script de setup, e o link leva à transação recusada no explorador.
   */
  tentativasRecusadas?: readonly TentativaRecusada[];
  /**
   * Publicações e correções do valor da cota (`cache.historicoValor`). Cada uma entra na ordem
   * de bloco e logIndex, junto com as movimentações, com o selo INFORMADO, mas só quando a
   * carteira tinha cotas naquele ponto: carteira sem cotas não recebe linha de preço.
   */
  historicoValor?: readonly EventoDeValor[];
};

/**
 * Unidades mínimas -> quantidade de cotas em texto, exata, com ponto decimal e sem zeros
 * sobrando: 100000000 -> "100"; 1176470589 -> "1176.470589". O site formata com Intl.
 */
export function unidadesParaCotas(unidades: bigint, decimals: number = DECIMALS): string {
  const sinal = unidades < 0n ? "-" : "";
  const valor = unidades < 0n ? -unidades : unidades;
  const base = 10n ** BigInt(decimals);
  const fracao = (valor % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${sinal}${valor / base}${fracao === "" ? "" : `.${fracao}`}`;
}

/**
 * Quantidade de cotas em texto ("1176.470589") -> texto no formato do idioma ("1.176,470589"),
 * sem passar por ponto flutuante: a parte inteira vai para o Intl como BigInt e as casas
 * decimais são copiadas como estão.
 */
export function formatarCotas(quantidade: string, idioma: string): string {
  const m = quantidade.match(/^(-?)(\d+)(?:\.(\d+))?$/);
  if (!m) return quantidade;
  const inteiro = new Intl.NumberFormat(idioma).format(BigInt(m[2]!));
  if (m[3] === undefined) return `${m[1]}${inteiro}`;
  const virgula = new Intl.NumberFormat(idioma).formatToParts(1.5).find((p) => p.type === "decimal")?.value ?? ".";
  return `${m[1]}${inteiro}${virgula}${m[3]}`;
}

/**
 * Valor com 6 casas decimais (texto, unidades mínimas) -> moeda no formato do idioma, exato:
 * centavos sempre, e mais casas só quando existem ("US$ 10,20", "US$ 10,2345"). Com `inteiro`,
 * só a parte inteira, arredondada para baixo ("R$ 76.500"), para os valores "cerca de".
 * O Intl recebe só a parte inteira, como BigInt; as casas decimais são escritas à mão.
 */
export function formatarMoeda6(
  valor6: string,
  moeda: "BRL" | "USD",
  idioma: string,
  opcoes: { inteiro?: boolean } = {},
): string {
  if (!/^\d+$/.test(valor6)) return valor6;
  const v = BigInt(valor6);
  const fracao = (v % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "").padEnd(2, "0");
  const casas = opcoes.inteiro ? 0 : fracao.length;
  const partes = new Intl.NumberFormat(idioma, {
    style: "currency",
    currency: moeda,
    // Como na tela /cota: em espanhol o padrão escreve "BRL"; narrowSymbol dá "R$".
    currencyDisplay: moeda === "BRL" ? "narrowSymbol" : "symbol",
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  }).formatToParts(v / 1_000_000n);
  return partes.map((p) => (p.type === "fraction" ? fracao : p.value)).join("");
}

/** "2026-12-01" -> "1 de dezembro de 2026" no idioma. É um dia do calendário: não muda com o fuso. */
export function formatarDataLonga(dataISO: string, idioma: string): string {
  const m = dataISO.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dataISO;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (d.toISOString().slice(0, 10) !== dataISO) return dataISO;
  return new Intl.DateTimeFormat(idioma, { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(d);
}

/** Parâmetros que são quantidade de cotas. */
const PARAMS_DE_COTAS = ["quantidade", "saldoDepois"] as const;

/**
 * Prepara os `params` de uma frase para o catálogo (next-intl):
 * - `quantidade` e `saldoDepois` saem formatados no idioma, exatos (`formatarCotas`);
 * - entra `n`, um número usado SÓ para o catálogo escolher singular ou plural;
 * - nas frases do valor da cota: `preco` (US$) e `cambio` (R$) exatos, `valorPosicao` e `variacao`
 *   (R$) só a parte inteira, porque a frase diz "cerca de", e `dataFoto` e `dataFotoAnterior` por extenso.
 * O catálogo escreve `{n, plural, one {{quantidade} cota} other {{quantidade} cotas}}`.
 * Não usar `{quantidade, plural, ... #}`: o "#" converte para ponto flutuante e arredonda para 3 casas.
 */
export function paramsParaTela(params: Readonly<Record<string, string>>, idioma: string): Record<string, string | number> {
  const saida: Record<string, string | number> = { ...params };
  for (const nome of PARAMS_DE_COTAS) {
    const valor = params[nome];
    if (valor !== undefined) saida[nome] = formatarCotas(valor, idioma);
  }
  if (params["quantidade"] !== undefined) saida["n"] = Number(params["quantidade"]);
  if (params["preco"] !== undefined) saida["preco"] = formatarMoeda6(params["preco"], "USD", idioma);
  if (params["cambio"] !== undefined) saida["cambio"] = formatarMoeda6(params["cambio"], "BRL", idioma);
  if (params["valorPosicao"] !== undefined) {
    saida["valorPosicao"] = formatarMoeda6(params["valorPosicao"], "BRL", idioma, { inteiro: true });
  }
  if (params["dataFoto"] !== undefined) saida["dataFoto"] = formatarDataLonga(params["dataFoto"], idioma);
  if (params["variacao"] !== undefined) saida["variacao"] = formatarMoeda6(params["variacao"], "BRL", idioma, { inteiro: true });
  if (params["dataFotoAnterior"] !== undefined) {
    saida["dataFotoAnterior"] = formatarDataLonga(params["dataFotoAnterior"], idioma);
  }
  return saida;
}

/** Tamanho máximo do texto livre da gestora (motivo de bloqueio ou de correção) na tela. */
export const LIMITE_DO_MOTIVO = 140;

/**
 * Texto livre da gestora (motivo de um bloqueio ou de uma correção do valor) -> texto para a frase:
 * quebras de linha e espaços sobrando viram um espaço só, e o que passa de `LIMITE_DO_MOTIVO`
 * é cortado com "…". Sem texto, `null`. É a mesma limpeza do bloco "Histórico do valor" da /cota;
 * o registro bruto continua mostrando o texto do log como está. Quem mostra escapa o resto.
 */
export function limparMotivo(motivo: unknown): string | null {
  if (typeof motivo !== "string") return null;
  const limpo = motivo.replace(/\s+/g, " ").trim();
  if (limpo === "") return null;
  return limpo.length > LIMITE_DO_MOTIVO ? `${limpo.slice(0, LIMITE_DO_MOTIVO - 1)}…` : limpo;
}

type Bruto = FraseTraduzida["bruto"][number];

/** Campos do log, com o nome que têm no contrato, e o trecho da frase que cada um explica. */
function brutoDoLog(log: Evento, voce: Endereco, params: Record<string, string>): Bruto[] {
  const parte = (endereco: string | null | undefined) => {
    const normal = enderecoOuNull(endereco);
    if (normal === null) return "";
    if (normal === voce) return "voce";
    return "contraparte" in params ? "contraparte" : "";
  };
  // Campo ausente ou endereço zero aparece como o endereço zero, que é o que está no log.
  const mostrar = (endereco: string | null | undefined) => enderecoOuNull(endereco) ?? ENDERECO_ZERO;
  const seExiste = (nome: string) => (nome in params ? nome : "");
  switch (log.tipo) {
    case "TRANSFERENCIA":
      return [
        { campo: "Transfer.from", valor: mostrar(log.de), trecho: parte(log.de) },
        { campo: "Transfer.to", valor: mostrar(log.para), trecho: parte(log.para) },
        { campo: "Transfer.value", valor: log.quantidade, trecho: seExiste("quantidade") },
      ];
    case "EMISSAO":
      return [
        { campo: "Emissao.para", valor: enderecoOuNull(log.para) ?? "", trecho: parte(log.para) },
        { campo: "Emissao.qtd", valor: log.quantidade, trecho: seExiste("quantidade") },
        // Nenhuma frase do catálogo mostra a referência: o campo aparece no registro bruto, sem trecho.
        { campo: "Emissao.refPagamento", valor: log.extra?.["refPagamento"] ?? "", trecho: "" },
      ];
    case "RESGATE": {
      const carteira = log.de ?? log.para;
      return [
        { campo: "Resgate.carteira", valor: enderecoOuNull(carteira) ?? "", trecho: parte(carteira) },
        { campo: "Resgate.qtd", valor: log.quantidade, trecho: seExiste("quantidade") },
      ];
    }
    case "BLOQUEIO": {
      const carteira = log.para ?? log.de;
      return [
        { campo: "Bloqueio.carteira", valor: enderecoOuNull(carteira) ?? "", trecho: parte(carteira) },
        { campo: "Bloqueio.motivo", valor: log.extra?.["motivo"] ?? "", trecho: seExiste("motivo") },
      ];
    }
    case "DESBLOQUEIO": {
      const carteira = log.para ?? log.de;
      return [
        { campo: "Desbloqueio.carteira", valor: enderecoOuNull(carteira) ?? "", trecho: parte(carteira) },
      ];
    }
  }
}

type Escolha = { chave: string; selo: Selo; params: Record<string, string>; complementos?: ComplementoDaFrase[] };

function escolher(m: Movimento, voce: Endereco): Escolha {
  switch (m.tipo) {
    case "EMISSAO": {
      if (m.transfer === null) return { chave: CHAVES.EMISSAO_SEM_MOVIMENTACAO, selo: "NAO_CONFIRMADO", params: {} };
      const ref = m.proprio?.extra?.["refPagamento"];
      // As cotas chegaram: isso o contrato garante (✅). A referência de pagamento é o que a
      // gestora escreveu (🟡), e o registro não comprova que houve pagamento (seção 3.3).
      if (temReferencia(ref)) {
        return {
          chave: CHAVES.EMISSAO_RECEBIDA,
          selo: "COMPROVADO",
          params: { refPagamento: ref! },
          complementos: [{ chave: CHAVES_DE_COMPLEMENTO.REFERENCIA_INFORMADA, params: { refPagamento: ref! }, selo: "INFORMADO" }],
        };
      }
      return {
        chave: CHAVES.EMISSAO_SEM_REFERENCIA,
        selo: "COMPROVADO",
        params: {},
        complementos: [{ chave: CHAVES_DE_COMPLEMENTO.REFERENCIA_AUSENTE, params: {}, selo: "NAO_CONFIRMADO" }],
      };
    }
    case "RESGATE":
      return m.transfer === null
        ? { chave: CHAVES.RESGATE_SEM_MOVIMENTACAO, selo: "NAO_CONFIRMADO", params: {} }
        : { chave: CHAVES.RESGATE, selo: "COMPROVADO", params: {} };
    case "TRANSFERENCIA":
      if (m.de === voce && m.para === voce) {
        return { chave: CHAVES.TRANSFERENCIA_PARA_SI_MESMA, selo: "COMPROVADO", params: {} };
      }
      return m.de === voce
        ? { chave: CHAVES.TRANSFERENCIA_ENVIADA, selo: "COMPROVADO", params: { contraparte: m.para ?? ENDERECO_ZERO } }
        : { chave: CHAVES.TRANSFERENCIA_RECEBIDA, selo: "COMPROVADO", params: { contraparte: m.de ?? ENDERECO_ZERO } };
    case "BLOQUEIO": {
      const motivo = limparMotivo(m.extra["motivo"]) ?? "";
      // O bloqueio o contrato garante (✅). O motivo é o que a gestora escreveu (🟡), ou falta (⚠️).
      return motivo === ""
        ? {
            chave: CHAVES.BLOQUEIO_SEM_MOTIVO,
            selo: "COMPROVADO",
            params: {},
            complementos: [{ chave: CHAVES_DE_COMPLEMENTO.MOTIVO_AUSENTE, params: {}, selo: "NAO_CONFIRMADO" }],
          }
        : {
            chave: CHAVES.BLOQUEIO_COM_MOTIVO,
            selo: "COMPROVADO",
            params: { motivo },
            complementos: [{ chave: CHAVES_DE_COMPLEMENTO.MOTIVO_DO_BLOQUEIO, params: { motivo }, selo: "INFORMADO" }],
          };
    }
    case "DESBLOQUEIO":
      return { chave: CHAVES.DESBLOQUEIO, selo: "COMPROVADO", params: {} };
  }
}

function datas(timestamp: number): { data: string; dataHora: string } {
  // Evento sem hora válida não derruba a linha do tempo: a data fica vazia.
  const instante = new Date(timestamp * 1000);
  const dataHora = Number.isNaN(instante.getTime()) ? "" : instante.toISOString().slice(0, 19) + "Z";
  return { data: dataHora.slice(0, 10), dataHora };
}

/** Frase de uma tentativa recusada, vista pela carteira `voce`. `null` se ela não participa. */
function fraseDaTentativa(
  t: TentativaRecusada,
  voce: Endereco,
  saldo: bigint,
  explorador: string,
  decimals: number,
): FraseTraduzida | null {
  const de = enderecoOuNull(t.de);
  const para = enderecoOuNull(t.para);
  const bloqueada = enderecoOuNull(t.carteira);
  if (de !== voce && para !== voce) return null;
  if (typeof t.quantidade !== "string" || !/^\d+$/.test(t.quantidade)) return null;

  let chave: string;
  let contraparte: Endereco | null;
  if (de === voce) {
    contraparte = para;
    if (para === null) chave = CHAVES.TENTATIVA_RESGATE_RECUSADO;
    else chave = bloqueada === voce ? CHAVES.TENTATIVA_SUA_CARTEIRA_BLOQUEADA : CHAVES.TENTATIVA_DESTINO_BLOQUEADO;
  } else {
    contraparte = de;
    if (de === null) chave = CHAVES.TENTATIVA_EMISSAO_RECUSADA;
    else chave = bloqueada === voce ? CHAVES.TENTATIVA_RECEBIMENTO_RECUSADO : CHAVES.TENTATIVA_ORIGEM_BLOQUEADA;
  }

  const params: Record<string, string> = {
    ...datas(t.timestamp),
    quantidade: unidadesParaCotas(BigInt(t.quantidade), decimals),
    saldoDepois: unidadesParaCotas(saldo, decimals),
    ...(contraparte === null ? {} : { contraparte }),
  };
  const parte = (endereco: Endereco | null) =>
    endereco === null ? "" : endereco === voce ? "voce" : "contraparte" in params ? "contraparte" : "";
  return {
    eventoId: t.txHash,
    chave,
    params,
    selo: "INFORMADO",
    linkProva: `${explorador}/tx/${t.txHash}`,
    bruto: [
      { campo: "tentativa.de", valor: de ?? ENDERECO_ZERO, trecho: parte(de) },
      { campo: "tentativa.para", valor: para ?? ENDERECO_ZERO, trecho: parte(para) },
      { campo: "tentativa.quantidade", valor: t.quantidade, trecho: "quantidade" },
      { campo: "tentativa.motivo", valor: t.motivo, trecho: "" },
      { campo: "tentativa.fonte", valor: t.fonte, trecho: "" },
      { campo: "timestamp", valor: String(t.timestamp), trecho: "data" },
      { campo: "bloco", valor: String(t.bloco), trecho: "" },
      { campo: "txHash", valor: t.txHash, trecho: "" },
    ],
  };
}

const POSITIVO_6 = /^[1-9]\d{0,77}$/;

/** Publicação ou correção legível: posição inteira, preço e câmbio positivos em texto e data AAAA-MM-DD. */
export function eventoDeValorLegivel(v: EventoDeValor): boolean {
  return (
    typeof v === "object" &&
    v !== null &&
    (v.tipo === "PUBLICADO" || v.tipo === "CORRIGIDO") &&
    Number.isSafeInteger(v.bloco) &&
    Number.isSafeInteger(v.logIndex) &&
    Number.isSafeInteger(v.snapshotId) &&
    Number.isSafeInteger(v.versao) &&
    typeof v.id === "string" &&
    typeof v.txHash === "string" &&
    typeof v.dataISO === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(v.dataISO) &&
    typeof v.precoCotaUSD6 === "string" &&
    POSITIVO_6.test(v.precoCotaUSD6) &&
    typeof v.cambioBRLporUSD6 === "string" &&
    POSITIVO_6.test(v.cambioBRLporUSD6)
  );
}

/**
 * Frase de uma publicação ou correção do valor da cota, vista por quem tinha `saldo` cotas
 * naquele ponto. Tudo nela é o que a gestora informou: selo INFORMADO, inclusive a posição em
 * reais, que é calculada a partir do preço e do câmbio dela (seção 4.1). Posição de menos de
 * R$ 1 usa as chaves `...MenosDeUmReal`, como a variação: a frase não diz "cerca de R$ 0".
 */
function fraseDoValor(
  v: EventoDeValor,
  saldo: bigint,
  explorador: string,
  decimals: number,
  variacao: ComplementoDaFrase | null,
): FraseTraduzida {
  const corrigido = v.tipo === "CORRIGIDO";
  const motivo = limparMotivo(v.motivo) ?? "";
  // A cota tem `decimals` casas e o preço e o câmbio têm 6: o valor em reais sai com 6 casas.
  const valorPosicao =
    (valorEmBRL6(saldo, BigInt(v.precoCotaUSD6), BigInt(v.cambioBRLporUSD6)) * 10n ** 6n) / 10n ** BigInt(decimals);
  const menosDeUmReal = valorPosicao < 1_000_000n;
  const params: Record<string, string> = {
    ...datas(v.timestamp),
    dataFoto: v.dataISO,
    preco: v.precoCotaUSD6,
    cambio: v.cambioBRLporUSD6,
    valorPosicao: valorPosicao.toString(),
    quantidade: unidadesParaCotas(saldo, decimals),
    saldoDepois: unidadesParaCotas(saldo, decimals),
    ...(corrigido && motivo !== "" ? { motivo } : {}),
  };
  const evento = corrigido ? "ValorCorrigido" : "ValorPublicado";
  const bruto: Bruto[] = corrigido
    ? [
        // O ValorCorrigido não repete a data: ela vem da foto, que o snapshotId identifica.
        { campo: `${evento}.snapshotId`, valor: String(v.snapshotId), trecho: "dataFoto" },
        { campo: `${evento}.versao`, valor: String(v.versao), trecho: "" },
        { campo: `${evento}.novoPrecoCotaUSD6`, valor: v.precoCotaUSD6, trecho: "preco" },
        { campo: `${evento}.novoCambioBRLporUSD6`, valor: v.cambioBRLporUSD6, trecho: "cambio" },
        { campo: `${evento}.motivo`, valor: typeof v.motivo === "string" ? v.motivo : "", trecho: "motivo" in params ? "motivo" : "" },
      ]
    : [
        { campo: `${evento}.snapshotId`, valor: String(v.snapshotId), trecho: "" },
        { campo: `${evento}.versao`, valor: String(v.versao), trecho: "" },
        { campo: `${evento}.dataISO`, valor: v.dataISO, trecho: "dataFoto" },
        { campo: `${evento}.precoCotaUSD6`, valor: v.precoCotaUSD6, trecho: "preco" },
        { campo: `${evento}.cambioBRLporUSD6`, valor: v.cambioBRLporUSD6, trecho: "cambio" },
      ];
  const complementos: ComplementoDaFrase[] | undefined = !corrigido
    ? variacao === null
      ? undefined
      : [variacao]
    : motivo === ""
      ? [{ chave: CHAVES_DE_COMPLEMENTO.MOTIVO_AUSENTE, params: {}, selo: "NAO_CONFIRMADO" }]
      : [{ chave: CHAVES_DE_COMPLEMENTO.MOTIVO_DA_CORRECAO, params: { motivo }, selo: "INFORMADO" }];
  return {
    eventoId: v.id,
    chave: corrigido
      ? menosDeUmReal
        ? CHAVES.VALOR_CORRIGIDO_MENOS_DE_UM_REAL
        : CHAVES.VALOR_CORRIGIDO
      : menosDeUmReal
        ? CHAVES.VALOR_PUBLICADO_MENOS_DE_UM_REAL
        : CHAVES.VALOR_PUBLICADO,
    params,
    selo: "INFORMADO",
    linkProva: `${explorador}/tx/${v.txHash}`,
    bruto: [
      ...bruto,
      { campo: "timestamp", valor: String(v.timestamp), trecho: "data" },
      { campo: "bloco", valor: String(v.bloco), trecho: "" },
      { campo: "txHash", valor: v.txHash, trecho: "" },
    ],
    ...(complementos ? { complementos } : {}),
  };
}

/**
 * Monta a linha do tempo da carteira, do evento mais antigo para o mais novo.
 *
 * - Emissão e resgate viram UMA frase, mesmo sendo dois logs. `eventoId` é o id do evento próprio.
 * - Evento repetido aparece uma vez. Transfer de valor zero não aparece.
 * - Com `contexto.tentativasRecusadas`, cada tentativa recusada da carteira entra depois dos
 *   eventos do bloco dela, sem mexer no saldo. Tentativa sem bloco não entra (fica só nas anomalias).
 * - Com `contexto.historicoValor`, cada publicação ou correção do valor da cota entra na ordem de
 *   bloco e logIndex, mas só se a carteira tinha cotas ali (saldo reconstruído até aquele ponto).
 *   Selo INFORMADO; `params`: `dataFoto`, `preco` e `cambio` (6 casas), `valorPosicao` (R$ com 6
 *   casas, aritmética inteira), `quantidade` e `saldoDepois` (as cotas que a carteira tinha) e, na
 *   correção, `motivo`. O motivo da correção também vem num complemento (🟡), ou o aviso de que falta (⚠️).
 *   A publicação de uma foto nova (não a primeira linha de valor que a carteira vê) ganha um
 *   complemento 🟡 com a variação da posição desde a versão que valia da foto anterior, só pelo
 *   preço e pelo câmbio (`variacaoDoValor`): `variacao` (R$ inteiros, 6 casas) e `dataFotoAnterior`.
 * - `params`: `data` (AAAA-MM-DD, UTC), `dataHora` (ISO, UTC), `quantidade` e `saldoDepois`
 *   (cotas, em texto exato) e, conforme a frase, `contraparte`, `motivo` e `refPagamento`.
 *   Para mostrar a data no fuso de quem lê, formatar `dataHora` com Intl (a `data` é UTC).
 *   Antes de entregar ao catálogo, passar por `paramsParaTela`.
 * - `selo` é o do fato principal. O que a gestora informou ou o que faltou vem em
 *   `complementos`, cada parte com a própria chave, os próprios parâmetros e o próprio selo.
 * - `bruto[].trecho`: nome do parâmetro que aquele campo explica, "voce" para a própria
 *   carteira, ou "" quando o campo não aparece na frase.
 */
export function traduzir(eventos: readonly Evento[], contexto: ContextoTraducao): FraseTraduzida[] {
  const voce = normalizarEndereco(contexto.carteira);
  const explorador = contexto.explorador.replace(/\/+$/, "");
  const decimals = contexto.decimals ?? DECIMALS;

  // Tentativas recusadas: uma por transação, em ordem de bloco.
  const tentativas = [
    ...new Map(
      (contexto.tentativasRecusadas ?? [])
        .filter((t) => Number.isSafeInteger(t.bloco))
        .map((t) => [t.txHash.toLowerCase(), t] as const),
    ).values(),
  ].sort((a, b) => a.bloco - b.bloco || (a.txHash < b.txHash ? -1 : 1));
  let proxima = 0;

  const frases: FraseTraduzida[] = [];
  let saldo = 0n;
  const tentativasAte = (bloco: number) => {
    for (; proxima < tentativas.length && tentativas[proxima]!.bloco <= bloco; proxima++) {
      const frase = fraseDaTentativa(tentativas[proxima]!, voce, saldo, explorador, decimals);
      if (frase !== null) frases.push(frase);
    }
  };

  // Publicações e correções do valor: uma por id, em ordem de bloco e logIndex. Se duas cópias
  // do mesmo id divergem, fica sempre a mesma, seja qual for a ordem de entrada.
  const porId = new Map<string, EventoDeValor>();
  for (const v of contexto.historicoValor ?? []) {
    if (!eventoDeValorLegivel(v)) continue;
    const id = v.id.toLowerCase();
    const visto = porId.get(id);
    if (visto === undefined || JSON.stringify(v) < JSON.stringify(visto)) porId.set(id, v);
  }
  const valores = [...porId.values()].sort((a, b) => a.bloco - b.bloco || a.logIndex - b.logIndex);
  let proximoValor = 0;
  /** A versão que vale de cada foto, até o ponto da leitura (a correção substitui a publicação). */
  const vigente = new Map<number, EventoDeValor>();
  /** A carteira já viu alguma linha de valor: só a partir da segunda há com o que comparar. */
  let jaViuValor = false;
  /** Valores publicados antes da posição (bloco, logIndex), com o saldo que a carteira tinha ali. */
  const valoresAntes = (bloco: number, logIndex: number) => {
    for (; proximoValor < valores.length; proximoValor++) {
      const v = valores[proximoValor]!;
      if (v.bloco > bloco || (v.bloco === bloco && v.logIndex >= logIndex)) break;
      tentativasAte(v.bloco - 1);
      if (saldo > 0n) {
        // Variação só na publicação de uma foto nova, contra a versão que valia da foto anterior.
        // Correção da mesma foto não mostra variação: a frase já diz que o valor foi corrigido.
        const anteriores = [...vigente.keys()].filter((id) => id < v.snapshotId);
        const anterior = anteriores.length === 0 ? undefined : vigente.get(Math.max(...anteriores));
        const variacao =
          v.tipo === "PUBLICADO" && jaViuValor && anterior !== undefined
            ? complementoDaVariacao(saldo, anterior, v, decimals)
            : null;
        frases.push(fraseDoValor(v, saldo, explorador, decimals, variacao));
        jaViuValor = true;
      }
      const atual = vigente.get(v.snapshotId);
      if (atual === undefined || v.versao >= atual.versao) vigente.set(v.snapshotId, v);
    }
  };

  for (const m of montarMovimentos(eventos)) {
    valoresAntes(m.bloco, m.logIndex);
    tentativasAte(m.bloco - 1);
    if (m.de !== voce && m.para !== voce) continue;
    if (m.transfer !== null) {
      if (m.quantidade === 0n) continue;
      if (m.de === voce) saldo -= m.quantidade;
      if (m.para === voce) saldo += m.quantidade;
    }

    const { chave, selo, params: proprios, complementos } = escolher(m, voce);
    const params: Record<string, string> = { ...datas(m.timestamp), ...proprios };
    if (m.tipo !== "BLOQUEIO" && m.tipo !== "DESBLOQUEIO") {
      params["quantidade"] = unidadesParaCotas(m.quantidade, decimals);
      params["saldoDepois"] = unidadesParaCotas(saldo, decimals);
    }

    const logs = [m.transfer, m.proprio].filter((l): l is Evento => l !== null);
    frases.push({
      eventoId: m.id,
      chave,
      params,
      selo,
      linkProva: `${explorador}/tx/${m.txHash}`,
      bruto: [
        ...logs.flatMap((l) => brutoDoLog(l, voce, params)),
        { campo: "timestamp", valor: String(m.timestamp), trecho: "data" },
        { campo: "bloco", valor: String(m.bloco), trecho: "" },
        { campo: "txHash", valor: m.txHash, trecho: "" },
      ],
      ...(complementos ? { complementos } : {}),
    });
  }
  valoresAntes(Number.MAX_SAFE_INTEGER, 0);
  tentativasAte(Number.MAX_SAFE_INTEGER);
  return frases;
}
