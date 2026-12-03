// Parte pura da tela /cota: cache + endereço digitado -> o que a tela mostra.
// Sem React, sem rede e sem texto de tela: devolve códigos, chaves e números em texto.
// A lógica de eventos, saldos e anomalias é do núcleo (pessoa C); aqui só se junta e se escolhe.
import { getAddress } from "viem";
import {
  detectarAnomalias,
  eventoDeValorLegivel,
  limparMotivo,
  lerDetalhe,
  normalizarEndereco,
  precoECambio,
  traduzir,
  unidadesParaCotas,
  valorEmBRL6,
  variacaoDoValor,
  type Anomalia,
  type Cache,
  type Endereco,
  type EventoDeValor,
  type FraseTraduzida,
  type Selo,
  type TipoAnomalia,
  diasUteisEntre,
} from "@hacklab/nucleo";
import {
  linkDaCarteira,
  linkDaTransacao,
  linkDaVersaoDoValor,
  linkDoBloco,
  linkDoCodigo,
  linkDosEventos,
  linkDoSaldo,
  linkDoUltimoBloqueio,
} from "./links";

/** Papéis do contrato (ADR 0023). `null`: esta fonte ainda não diz quem tem cada papel. */
export type Papeis = Record<"ADMIN" | "EMISSOR" | "COMPLIANCE", Endereco[]>;

/** De onde vieram os dados: cópia gravada pelo indexador ou leitura ao vivo da rede. */
export type Origem = { tipo: "COPIA"; geradoEm: string } | { tipo: "AO_VIVO"; lidoEm: string };

/** Tudo o que a fonte de dados entrega à tela (ver dados.ts). */
export type DadosDaCota = {
  cache: Cache;
  origem: Origem;
  /** Último bloco confirmado. Eventos acima dele aparecem como "aguardando confirmação". */
  blocoSeguro: number;
  papeis: Papeis | null;
};

/** Para onde as cotas foram nesta frase, do ponto de vista da carteira. */
export type Movimento = "ENTRADA" | "SAIDA" | "NENHUM";

export type FraseNaTela = FraseTraduzida & {
  bloco: number;
  /** false: o bloco ainda pode ser descartado pela rede. */
  confirmada: boolean;
  /** ids dos pontos de atenção ligados a esta frase. */
  anomalias: string[];
  movimento: Movimento;
};

/**
 * Pontos de atenção que só a tela acusa (não estão no cache): HISTORICO_VALOR_ILEGIVEL, quando
 * `cache.historicoValor` traz itens fora do formato, que a linha do tempo e o histórico descartam.
 */
export type TipoDaTela = "HISTORICO_VALOR_ILEGIVEL";

export type AnomaliaNaTela = {
  id: string;
  tipo: TipoAnomalia | TipoDaTela;
  /** Detalhe já lido ("a=1;b=2" -> objeto). Quantidades em cotas, texto exato. */
  params: Record<string, string>;
  /** Transação no explorador, quando existe. */
  linkProva: string | null;
  /** id do elemento da frase na linha do tempo, quando ela aparece lá. */
  ancora: string | null;
};

export type Valor =
  | {
      situacao: "PUBLICADO";
      selo: "INFORMADO";
      /** Valor da posição em reais, com 6 casas, arredondado para baixo. */
      brl6: string;
      dataISO: string;
      snapshotId: number;
      versao: number;
      precoCotaUSD6: string;
      cambioBRLporUSD6: string;
      corrigido: boolean;
      /** Motivo da correção, como a gestora escreveu (ValorCota.motivoDe), limpo e cortado. */
      motivoCorrecao: string | null;
      /** Dias entre a data do preço e hoje. Acima de 1, a tela avisa. */
      diasDeAtraso: number;
      /**
       * Quanto o valor do saldo de agora mudou desde a foto anterior, só pelo preço e pelo câmbio
       * publicados (não conta movimentações). `null` na primeira foto e com saldo zero.
       */
      variacao: VariacaoNoResumo | null;
    }
  | {
      situacao: "AUSENTE";
      /** SEM_PRECO: a gestora não publicou um preço legível. SEM_SALDO: o saldo do contrato não foi lido. */
      motivo: "SEM_PRECO" | "SEM_SALDO";
      selo: "NAO_CONFIRMADO";
    };

/** Variação do valor estimado desde a foto anterior. A chave escolhe a frase do catálogo `extrato.valor.variacao`. */
export type VariacaoNoResumo = {
  chave: "maior" | "menor" | "igual" | "menosDeUmReal";
  selo: "INFORMADO";
  /** Tamanho da diferença em reais inteiros, arredondado para baixo, com 6 casas. */
  brl6: string;
  dataISOAnterior: string;
  snapshotIdAnterior: number;
  versaoAnterior: number;
  /**
   * A versão comparada da foto anterior é uma correção feita DEPOIS da publicação da foto atual.
   * O resumo fala de agora (a versão que vale); a linha do tempo, daquele momento (a versão que
   * valia quando a foto nova saiu). Com isso true, a frase do resumo avisa que usou o valor
   * corrigido. Sem `historicoValor` não dá para saber quando foi a correção: false.
   */
  comparadoComCorrecaoPosterior: boolean;
};

/** O atalho para o registro público de cada dado da tela. `null`: sem explorador ou sem como conferir. */
export type LinksDoExtrato = {
  carteira: string | null;
  /** Saldo: o contrato das cotas filtrado pela carteira. */
  saldo: string | null;
  /** Valor estimado, preço e câmbio: a transação da versão em uso (ou os eventos do contrato do valor). */
  valor: string | null;
  /** O valor da foto anterior usado na variação. */
  valorAnterior: string | null;
  /** O estado de bloqueio: a transação do último bloqueio ou desbloqueio. */
  bloqueio: { tipo: "BLOQUEIO" | "DESBLOQUEIO"; href: string } | null;
  /** O contrato das cotas (código verificado). */
  contrato: string | null;
  /** Os eventos do contrato das cotas (inclusive as mudanças de papéis). */
  eventosDoContrato: string | null;
  /** O bloco até onde a cópia leu. */
  copia: string | null;
};

export type Saldo =
  | {
      situacao: "LIDO";
      /** Saldo lido do contrato, em unidades mínimas. */
      unidades: string;
      cotas: string;
      reconstruidoCotas: string;
      confereHistorico: boolean;
      selo: Selo;
    }
  | {
      /** O saldo do contrato não foi lido (ou veio ilegível). Nunca vira zero. */
      situacao: "NAO_LIDO";
      reconstruidoCotas: string;
      selo: "NAO_CONFIRMADO";
    };

/** Uma publicação ou correção do valor de uma foto, para o bloco "Histórico do valor da cota". */
export type RegistroDoValor = {
  tipo: "PUBLICADO" | "CORRIGIDO";
  versao: number;
  precoCotaUSD6: string;
  cambioBRLporUSD6: string;
  /** Motivo da correção, limpo e cortado. `null` na publicação ou quando a gestora não informou. */
  motivo: string | null;
  /** Hora da transação, ISO em UTC ("" se ilegível). */
  dataHora: string;
  /** Transação no explorador; "" sem explorador (rede local). */
  linkProva: string;
  confirmada: boolean;
};

/** O valor de uma foto: a versão que vale agora e todas as versões, da publicação às correções. */
export type FotoDoValor = {
  snapshotId: number;
  dataISO: string;
  selo: "INFORMADO";
  /** A versão mais alta: é a que vale. */
  atual: RegistroDoValor;
  corrigido: boolean;
  registros: RegistroDoValor[];
};

export type MotivoSemComprovante = "SEM_SALDO" | "NAO_CONFERE" | "SEM_CADEADO" | "BLOQUEADA";

export type Extrato = {
  carteira: Endereco;
  saldo: Saldo;
  valor: Valor;
  /** Bloqueada agora, com o motivo informado no último bloqueio. */
  bloqueio: { motivo: string | null } | null;
  frases: FraseNaTela[];
  anomalias: AnomaliaNaTela[];
  /** Histórico do valor da cota, foto por foto. `null` quando o cache não traz `historicoValor`. */
  historicoValor: FotoDoValor[] | null;
  podeComprovar: boolean;
  /** Por que o comprovante não é oferecido. `null` quando é. */
  semComprovante: MotivoSemComprovante | null;
  links: LinksDoExtrato;
};

export type ValidacaoEndereco =
  | { tipo: "VAZIO" }
  | { tipo: "ENDERECO_INVALIDO" }
  | { tipo: "ENDERECO_COM_ERRO_DE_DIGITACAO" }
  | { tipo: "ENDERECO_ZERO" }
  | { tipo: "OK"; carteira: Endereco };

export type Consulta =
  | Exclude<ValidacaoEndereco, { tipo: "OK" }>
  | { tipo: "DADOS_INVALIDOS" }
  | { tipo: "SEM_EVENTOS"; carteira: Endereco }
  | { tipo: "EXTRATO"; extrato: Extrato };

const INTEIRO = /^\d+$/;
const ZERO = "0x0000000000000000000000000000000000000000";

/** Confere só o endereço digitado. Roda antes de carregar os dados: o erro de digitação vem primeiro. */
export function validarEndereco(digitado: string): ValidacaoEndereco {
  const texto = digitado.trim();
  if (texto === "") return { tipo: "VAZIO" };
  if (!/^0x[0-9a-fA-F]{40}$/.test(texto)) return { tipo: "ENDERECO_INVALIDO" };
  // Maiúsculas e minúsculas misturadas carregam uma verificação (EIP-55): se não bate, houve erro de
  // digitação. Tudo minúsculo ou tudo maiúsculo não tem verificação e vale como está.
  const hex = texto.slice(2);
  const semVerificacao = hex === hex.toLowerCase() || hex === hex.toUpperCase();
  if (!semVerificacao && getAddress(texto) !== texto) return { tipo: "ENDERECO_COM_ERRO_DE_DIGITACAO" };
  const carteira = normalizarEndereco(texto);
  // O endereço zero é de onde as cotas "nascem" e para onde "morrem" no registro: não é uma carteira.
  if (carteira === ZERO) return { tipo: "ENDERECO_ZERO" };
  return { tipo: "OK", carteira };
}

/** AAAA-MM-DD que existe no calendário -> milissegundos UTC; senão NaN. */
function lerDia(iso: unknown): number {
  if (typeof iso !== "string") return NaN;
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return NaN;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(t).toISOString().slice(0, 10) === iso ? t : NaN;
}

/**
 * Fotos com valor legível, da que vale agora para a mais antiga, pelo número da foto, como no
 * tradutor (revisão de 01/12): as fotos são sequenciais, e a data é só o que a gestora informou.
 */
function valoresEmOrdem(cache: Cache): [string, Cache["valores"][string]][] {
  return Object.entries(cache.valores)
    .filter(([id, v]) => INTEIRO.test(id) && typeof v === "object" && v !== null && !Number.isNaN(lerDia(v.dataISO)))
    .sort(([ia], [ib]) => Number(ib) - Number(ia));
}

/** O preço que vale: o da foto de número maior, com data legível. */
function ultimoValor(cache: Cache): [string, Cache["valores"][string]] | undefined {
  return valoresEmOrdem(cache)[0];
}

/** A foto anterior à que vale (número menor), com preço e câmbio legíveis, ou undefined. */
function valorAnterior(cache: Cache, snapshotId: number): [number, Cache["valores"][string], { precoCotaUSD6: bigint; cambioBRLporUSD6: bigint }] | undefined {
  for (const [id, v] of valoresEmOrdem(cache)) {
    if (Number(id) >= snapshotId) continue;
    try {
      return [Number(id), v, precoECambio(v)];
    } catch {
      return undefined;
    }
  }
  return undefined;
}

const CHAVE_DA_VARIACAO = { MAIS: "maior", MENOS: "menor", IGUAL: "igual" } as const;

/** (bloco, logIndex) de `a` vem depois do de `b`. */
const depoisDe = (a: EventoDeValor, b: EventoDeValor) => a.bloco > b.bloco || (a.bloco === b.bloco && a.logIndex > b.logIndex);

/**
 * A versão `versaoAnterior` da foto `snapshotIdAnterior` é uma correção feita depois da publicação
 * da foto `snapshotId`. Sem os dois registros no histórico, não dá para saber: false.
 */
function correcaoDepoisDaFoto(
  historico: readonly EventoDeValor[] | undefined,
  snapshotIdAnterior: number,
  versaoAnterior: number,
  snapshotId: number,
): boolean {
  const correcao = historico?.find((v) => v.tipo === "CORRIGIDO" && v.snapshotId === snapshotIdAnterior && v.versao === versaoAnterior);
  const publicacao = historico?.find((v) => v.tipo === "PUBLICADO" && v.snapshotId === snapshotId);
  return correcao !== undefined && publicacao !== undefined && depoisDe(correcao, publicacao);
}

/** Variação do valor do saldo de agora desde a foto anterior, só pelo preço e pelo câmbio. */
function variacaoNoResumo(
  cache: Cache,
  unidades: bigint,
  snapshotId: number,
  atual: { precoCotaUSD6: bigint; cambioBRLporUSD6: bigint },
  historico: readonly EventoDeValor[] | undefined,
): VariacaoNoResumo | null {
  if (unidades === 0n) return null;
  const anterior = valorAnterior(cache, snapshotId);
  if (anterior === undefined) return null;
  const [snapshotIdAnterior, v, preco] = anterior;
  const r = variacaoDoValor(unidades, preco, atual, cache.decimals);
  return {
    chave: r.menosDeUmReal ? "menosDeUmReal" : CHAVE_DA_VARIACAO[r.direcao],
    selo: "INFORMADO",
    brl6: r.brl6,
    dataISOAnterior: v.dataISO,
    snapshotIdAnterior,
    versaoAnterior: v.versao,
    comparadoComCorrecaoPosterior: correcaoDepoisDaFoto(historico, snapshotIdAnterior, v.versao, snapshotId),
  };
}

function valorDaPosicao(cache: Cache, unidades: bigint | null, hojeISO: string, historico: readonly EventoDeValor[] | undefined): Valor {
  if (unidades === null) return { situacao: "AUSENTE", motivo: "SEM_SALDO", selo: "NAO_CONFIRMADO" };
  const ausente: Valor = { situacao: "AUSENTE", motivo: "SEM_PRECO", selo: "NAO_CONFIRMADO" };
  const ultimo = ultimoValor(cache);
  if (ultimo === undefined) return ausente;
  const [snapshotId, v] = ultimo;
  let preco: { precoCotaUSD6: bigint; cambioBRLporUSD6: bigint };
  try {
    preco = precoECambio(v);
  } catch {
    return ausente;
  }
  // Em dias úteis: o preço de sexta continua em dia na segunda (nucleo/src/dias-uteis.ts).
  const dias = diasUteisEntre(v.dataISO, hojeISO);
  return {
    situacao: "PUBLICADO",
    selo: "INFORMADO",
    brl6: valorEmBRL6(unidades, preco.precoCotaUSD6, preco.cambioBRLporUSD6).toString(),
    dataISO: v.dataISO,
    snapshotId: Number(snapshotId),
    versao: v.versao,
    precoCotaUSD6: v.precoCotaUSD6,
    cambioBRLporUSD6: v.cambioBRLporUSD6,
    corrigido: v.corrigido === true,
    motivoCorrecao: v.corrigido === true ? limparMotivo((v as { motivo?: unknown }).motivo) : null,
    // Data no futuro conta como em dia; data inválida já ficou de fora em ultimoValor.
    diasDeAtraso: Number.isNaN(dias) ? 0 : Math.max(0, dias),
    variacao: variacaoNoResumo(cache, unidades, Number(snapshotId), preco, historico),
  };
}

/**
 * `cache.historicoValor` legível, ou `undefined` se o cache não traz (campo opcional da seção 6.2).
 * `ilegivel`: o campo existe, mas não é uma lista ou tem itens fora do formato, que ficam de fora
 * da linha do tempo e do histórico; a tela avisa nos pontos de atenção, em vez de sumir calada.
 */
function historicoDoCache(cache: Cache): { legiveis: EventoDeValor[] | undefined; ilegivel: boolean } {
  const h: unknown = (cache as { historicoValor?: unknown }).historicoValor;
  if (h === undefined) return { legiveis: undefined, ilegivel: false };
  if (!Array.isArray(h)) return { legiveis: undefined, ilegivel: true };
  const legiveis = h.filter((v) => eventoDeValorLegivel(v as EventoDeValor));
  return { legiveis, ilegivel: legiveis.length !== h.length };
}

/** Publicações e correções agrupadas por foto, da foto mais antiga para a mais nova. */
export function montarHistoricoDoValor(
  historico: readonly EventoDeValor[] | undefined,
  explorador: string,
  blocoSeguro: number,
): FotoDoValor[] | null {
  if (historico === undefined || historico.length === 0) return null;
  const porFoto = new Map<number, Map<string, EventoDeValor>>();
  for (const v of historico) {
    const daFoto = porFoto.get(v.snapshotId) ?? new Map<string, EventoDeValor>();
    daFoto.set(v.id.toLowerCase(), v); // o mesmo registro repetido conta uma vez
    porFoto.set(v.snapshotId, daFoto);
  }
  return [...porFoto.entries()]
    .sort(([a], [b]) => a - b)
    .map(([snapshotId, daFoto]) => {
      const registros = [...daFoto.values()]
        .sort((a, b) => a.versao - b.versao || a.bloco - b.bloco || a.logIndex - b.logIndex)
        .map(
          (v): RegistroDoValor => ({
            tipo: v.tipo,
            versao: v.versao,
            precoCotaUSD6: v.precoCotaUSD6,
            cambioBRLporUSD6: v.cambioBRLporUSD6,
            motivo: v.tipo === "CORRIGIDO" ? limparMotivo(v.motivo) : null,
            dataHora: dataHoraDe(v.timestamp),
            linkProva: explorador === "" ? "" : `${explorador}/tx/${v.txHash}`,
            confirmada: v.bloco <= blocoSeguro,
          }),
        );
      const atual = registros[registros.length - 1]!;
      // A data da foto é a da publicação (a correção repete a mesma).
      const dataISO = [...daFoto.values()].find((v) => v.tipo === "PUBLICADO")?.dataISO ?? [...daFoto.values()][0]!.dataISO;
      return { snapshotId, dataISO, selo: "INFORMADO" as const, atual, corrigido: atual.versao > 1, registros };
    });
}

function dataHoraDe(timestamp: number): string {
  const d = new Date(timestamp * 1000);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 19) + "Z";
}

/** O que a Lina explica na camada expandida: um texto por tipo de frase (catálogo `extrato.lina`). */
export type TipoParaALina =
  | "emissao"
  | "transferencia"
  | "bloqueio"
  | "desbloqueio"
  | "resgate"
  | "tentativa"
  | "valorPublicado"
  | "valorCorrigido";

export function tipoParaALina(chave: string): TipoParaALina | null {
  // Também as frases de posição de menos de R$ 1 (evento.valor.publicadoMenosDeUmReal...).
  if (chave.startsWith("evento.valor.publicado")) return "valorPublicado";
  if (chave.startsWith("evento.valor.corrigido")) return "valorCorrigido";
  const tipo = chave.split(".")[1];
  switch (tipo) {
    case "emissao":
    case "transferencia":
    case "bloqueio":
    case "desbloqueio":
    case "resgate":
    case "tentativa":
      return tipo;
    default:
      return null;
  }
}

function ancoraDe(eventoId: string): string {
  return `evento-${eventoId}`;
}

const transacaoDe = (id: string) => id.split(":")[0]!.toLowerCase();

/** A frase da linha do tempo a que a anomalia se refere: mesmo id; senão, a mesma transação. */
function fraseDa(alvo: string | undefined, frases: readonly FraseNaTela[]): FraseNaTela | undefined {
  if (alvo === undefined) return undefined;
  const id = alvo.toLowerCase();
  return (
    frases.find((f) => f.eventoId.toLowerCase() === id) ??
    frases.find((f) => transacaoDe(f.eventoId) === transacaoDe(id))
  );
}

function alvoDa(a: Anomalia): string | undefined {
  return a.eventoId ?? lerDetalhe(a.detalhe)["txHash"];
}

/** Onde conferir um ponto de atenção do valor da cota, que não aponta para uma movimentação. */
function linkDoValorDaAnomalia(
  params: Record<string, string>,
  explorador: string,
  valorCota: string,
  historico: readonly EventoDeValor[] | undefined,
): string | null {
  const snapshotId = Number(params["snapshotId"]);
  const versao = Number(params["versao"]);
  if (params["situacao"] === "CORRIGIDO" && Number.isSafeInteger(snapshotId) && Number.isSafeInteger(versao)) {
    return linkDaVersaoDoValor(explorador, valorCota, historico, snapshotId, versao);
  }
  return linkDosEventos(explorador, valorCota);
}

function anomaliaNaTela(
  a: Anomalia,
  frases: readonly FraseNaTela[],
  explorador: string,
  decimals: number,
  valorCota: string,
  historico: readonly EventoDeValor[] | undefined,
): AnomaliaNaTela {
  const params = lerDetalhe(a.detalhe);
  if (a.tipo === "SALDO_DIVERGENTE") {
    for (const nome of ["onChain", "reconstruido"]) {
      const v = params[nome];
      if (v !== undefined && /^-?\d+$/.test(v)) params[nome] = unidadesParaCotas(BigInt(v), decimals);
    }
  }
  const frase = fraseDa(alvoDa(a), frases);
  const alvo = alvoDa(a);
  return {
    id: a.id,
    tipo: a.tipo,
    params,
    // Sem explorador (rede local), não há link: nem quebrado, nem inventado. O ponto de atenção do
    // valor da cota não tem movimentação: leva à correção, ou aos eventos do contrato do valor.
    linkProva:
      explorador === ""
        ? null
        : frase?.linkProva ||
          (alvo ? linkDaTransacao(explorador, transacaoDe(alvo)) : null) ||
          (a.tipo === "VALOR_DESATUALIZADO" ? linkDoValorDaAnomalia(params, explorador, valorCota, historico) : null),
    ancora: frase ? ancoraDe(frase.eventoId) : null,
  };
}

function movimentoDa(chave: string): Movimento {
  switch (chave) {
    case "evento.emissao.recebida":
    case "evento.emissao.semReferencia":
    case "evento.transferencia.recebida":
      return "ENTRADA";
    case "evento.transferencia.enviada":
    case "evento.resgate.feito":
      return "SAIDA";
    default:
      return "NENHUM";
  }
}

/** Lê o endereço digitado e monta o extrato daquela carteira. `hojeISO`: hoje em Brasília (AAAA-MM-DD). */
export function consultarCarteira(dados: DadosDaCota, digitado: string, hojeISO: string): Consulta {
  const validacao = validarEndereco(digitado);
  if (validacao.tipo !== "OK") return validacao;
  // Cache com itens fora do formato não derruba a página: vira "dados inválidos".
  try {
    return montar(dados, validacao.carteira, hojeISO);
  } catch {
    return { tipo: "DADOS_INVALIDOS" };
  }
}

function montar(dados: DadosDaCota, carteira: Endereco, hojeISO: string): Consulta {
  const { cache } = dados;
  const explorador = cache.rede.explorador.replace(/\/+$/, "");
  const decimals = cache.decimals;

  const { legiveis: historicoValor, ilegivel: historicoIlegivel } = historicoDoCache(cache);
  const traduzidas = traduzir(cache.eventos, {
    carteira,
    explorador,
    decimals,
    tentativasRecusadas: cache.tentativasRecusadas,
    historicoValor,
  });

  // Anomalias da carteira. As do valor da cota são recalculadas com a data de hoje, pela mesma
  // regra do núcleo, para o resumo e os pontos de atenção dizerem a mesma coisa.
  const daCarteira = cache.anomalias.filter(
    (a) => a.tipo !== "VALOR_DESATUALIZADO" && a.carteira !== undefined && normalizarEndereco(a.carteira) === carteira,
  );
  const doValor = detectarAnomalias([], {}, cache.valores, [], { hojeISO }).map((a, i) => ({ ...a, id: `V${i + 1}` }));
  const minhas = [...daCarteira, ...doValor];

  const estado = cache.carteiras[carteira];
  if (traduzidas.length === 0 && estado === undefined && daCarteira.length === 0) {
    return { tipo: "SEM_EVENTOS", carteira };
  }

  const frases: FraseNaTela[] = traduzidas.map((f) => {
    const bloco = Number(f.bruto.find((b) => b.campo === "bloco")?.valor ?? NaN);
    return {
      ...f,
      // Sem explorador (rede local), o tradutor montaria "/tx/0x...", um link quebrado.
      linkProva: explorador === "" ? "" : f.linkProva,
      bloco,
      confirmada: Number.isFinite(bloco) && bloco <= dados.blocoSeguro,
      anomalias: [],
      movimento: movimentoDa(f.chave),
    };
  });
  for (const a of daCarteira) fraseDa(alvoDa(a), frases)?.anomalias.push(a.id);

  // Saldo: o lido do contrato. Sem leitura (carteira fora de `carteiras`, ou valor ilegível), não há zero.
  const reconstruidoTexto = estado && /^-?\d+$/.test(String(estado.saldoReconstruido)) ? estado.saldoReconstruido : null;
  const ultimaComSaldo = [...frases].reverse().find((f) => f.params["saldoDepois"] !== undefined && f.chave.startsWith("evento.") && !f.chave.startsWith("evento.tentativa."));
  const reconstruidoCotas =
    reconstruidoTexto !== null
      ? unidadesParaCotas(BigInt(reconstruidoTexto), decimals)
      : (ultimaComSaldo?.params["saldoDepois"] ?? "0");

  let saldo: Saldo;
  let unidades: bigint | null = null;
  if (estado !== undefined && typeof estado.saldoOnChain === "string" && INTEIRO.test(estado.saldoOnChain)) {
    unidades = BigInt(estado.saldoOnChain);
    const reconstruido = reconstruidoTexto !== null ? BigInt(reconstruidoTexto) : null;
    const confere = estado.consistente === true && reconstruido === unidades;
    saldo = {
      situacao: "LIDO",
      unidades: unidades.toString(),
      cotas: unidadesParaCotas(unidades, decimals),
      reconstruidoCotas,
      confereHistorico: confere,
      selo: confere ? "COMPROVADO" : "NAO_CONFIRMADO",
    };
  } else {
    saldo = { situacao: "NAO_LIDO", reconstruidoCotas, selo: "NAO_CONFIRMADO" };
  }

  const ultimoBloqueio = [...frases].reverse().find((f) => f.chave.startsWith("evento.bloqueio."));
  const bloqueada = estado?.bloqueada === true;

  let semComprovante: MotivoSemComprovante | null = null;
  if (saldo.situacao !== "LIDO" || !saldo.confereHistorico) semComprovante = "NAO_CONFERE";
  else if (unidades === 0n) semComprovante = "SEM_SALDO";
  else if (bloqueada) semComprovante = "BLOQUEADA";
  else if (!estado?.impressao) semComprovante = "SEM_CADEADO";

  const valor = valorDaPosicao(cache, unidades, hojeISO, historicoValor);
  const { cotaToken, valorCota } = cache.contratos;
  const links: LinksDoExtrato = {
    carteira: linkDaCarteira(explorador, carteira),
    saldo: linkDoSaldo(explorador, cotaToken, carteira),
    valor:
      valor.situacao === "PUBLICADO"
        ? linkDaVersaoDoValor(explorador, valorCota, historicoValor, valor.snapshotId, valor.versao)
        : linkDosEventos(explorador, valorCota),
    valorAnterior:
      valor.situacao === "PUBLICADO" && valor.variacao !== null
        ? linkDaVersaoDoValor(explorador, valorCota, historicoValor, valor.variacao.snapshotIdAnterior, valor.variacao.versaoAnterior)
        : null,
    bloqueio: linkDoUltimoBloqueio(frases),
    contrato: linkDoCodigo(explorador, cotaToken),
    eventosDoContrato: linkDosEventos(explorador, cotaToken),
    copia: linkDoBloco(explorador, cache.blocoFinal),
  };

  return {
    tipo: "EXTRATO",
    extrato: {
      carteira,
      saldo,
      valor,
      bloqueio: bloqueada ? { motivo: ultimoBloqueio?.params["motivo"] ?? null } : null,
      frases,
      anomalias: [
        ...minhas.map((a) => anomaliaNaTela(a, frases, explorador, decimals, valorCota, historicoValor)),
        ...(historicoIlegivel
          ? [{ id: "H1", tipo: "HISTORICO_VALOR_ILEGIVEL" as const, params: {}, linkProva: linkDosEventos(explorador, valorCota), ancora: null }]
          : []),
      ],
      historicoValor: montarHistoricoDoValor(historicoValor, explorador, dados.blocoSeguro),
      podeComprovar: semComprovante === null,
      semComprovante,
      links,
    },
  };
}

/** Nome do parâmetro que o campo explica -> rótulo no catálogo. */
const TRECHOS = new Set(["quantidade", "voce", "contraparte", "data", "motivo", "refPagamento", "dataFoto", "preco", "cambio"]);

/** O trecho que a frase de fato usa (o tradutor marca alguns que a frase não cita). */
export function trechoUsado(f: FraseNaTela, trecho: string): boolean {
  if (!TRECHOS.has(trecho)) return false;
  if (trecho === "voce" || trecho === "data") return true;
  if (trecho === "refPagamento") return false; // nenhuma frase cita a referência
  return trecho in f.params;
}
