// Pedido de comprovação e foto do dia -> blocos (frase, selo, link), no estilo de texto.ts.
//
// O assistente só entrega links e repete o que já está publicado com o site (a cópia do registro
// público e os arquivos das fotos). Ele não cria pedido, não gera nem confere comprovante e não
// refaz a conta da foto: isso acontece nas páginas, no aparelho de cada pessoa.
//
// Regras deste arquivo:
// - nenhuma chamada à rede e nenhum uso do Poseidon: do núcleo entram só a conversão de reais para
//   cotas, a leitura do formato do pedido e da foto e a contagem do grupo;
// - nenhum número é calculado aqui: o mínimo sai de `converterBRLparaCotas`, como em `criarPedido`,
//   e os números são escritos pelos formatadores das telas /pedir, /provar e /verificar;
// - o contato de quem pediu (WhatsApp ou e-mail no link do pedido) nunca é lido: o texto é cortado
//   no primeiro "&" antes de qualquer leitura;
// - erro nunca vira zero: quando não dá para saber, a frase diz "não foi possível…".
import {
  GRUPO_MINIMO_DE_ANONIMATO,
  VALIDADE_PEDIDO_S,
  codificarPedidoParaLink,
  converterBRLparaCotas,
  decodificarPedido,
  grupoDeAnonimato,
  motivoEhEstrito,
  pedidoEmNumeros,
  precoECambio,
  validarFoto,
  type Cache,
  type Foto,
  type Motivo,
  type PedidoEmNumeros,
  type Selo,
} from "@hacklab/nucleo";
import { carregarDados } from "@/app/[locale]/cota/dados";
import type { DadosDaCota } from "@/app/[locale]/cota/extrato";
import { dataHoraEmBrasilia } from "@/app/[locale]/cota/formatar";
import { linkDaTransacao } from "@/app/[locale]/cota/links";
import { cotasInteirasDoPedido, extrairCodigo, formatarData, formatarReais, formatarUnidades } from "@/lib/formatos";
import { montarLinkDoPedir } from "@/lib/link-do-pedir";
import { blocosDaExplicacao } from "./explicacoes";
import { blocoAviso, blocoDeErro, type Escrita } from "./texto";
import type { Bloco, Contexto, Item, Link, Saida } from "./tipos";

/**
 * Investidor qualificado: o pedido começa em R$ 1.000.000 (o comprovante confirma "mais de").
 * É a mesma regra da tela /pedir (`PISO_QUALIFICADO_BRL6` em Pedidor.tsx), aqui em reais inteiros.
 */
const PISO_QUALIFICADO_REAIS = 1_000_000n;
const UM_REAL_BRL6 = 1_000_000n;
const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

const ok = (blocos: Bloco[]): Saida => ({ erro: false, blocos });
const falha = (blocos: Bloco[]): Saida => ({ erro: true, blocos });

const link = (rotulo: string, href: string | null | undefined): Link[] => (href ? [{ rotulo, href }] : []);

function comSelo(e: Escrita, texto: string, selo: Selo, extra: Partial<Item> = {}): Item {
  return { texto, selo, seloTexto: e.t("assistente.rotulo.selo", { selo: e.t(`extrato.selo.${selo}`) }), ...extra };
}

const comparacaoDe = (e: Escrita, estrito: boolean) => e.t(estrito ? "verificar.maisDe" : "verificar.pelomenos");

/** Um pedido vale 24 horas (núcleo, envio.ts). O número sai da constante, para o texto não envelhecer. */
const horasDeValidade = () => VALIDADE_PEDIDO_S / 3600;

/** A frase "R$ X equivalem a cerca de N cotas…" das telas /provar e /verificar (`ConversaoDoPedido`). */
function fraseDaConversao(
  e: Escrita,
  v: { valorBRL6: bigint; minimo: bigint; estrito: boolean; precoCotaUSD6: bigint; cambioBRLporUSD6: bigint; dataISO: string },
): string {
  return e.t(v.estrito ? "comprovante.conversaoTelaEstrita" : "comprovante.conversaoTela", {
    valor: formatarReais(v.valorBRL6, e.idioma),
    cotas: cotasInteirasDoPedido(v.minimo, v.estrito, e.idioma),
    preco: formatarUnidades(v.precoCotaUSD6, e.idioma, 6, 2),
    cambio: formatarUnidades(v.cambioBRLporUSD6, e.idioma, 6, 2),
    data: formatarData(v.dataISO, e.idioma),
  });
}

/** "Cópia de <data e hora>": de quando são o preço e o câmbio usados. */
function itemDaCopia(e: Escrita, dados: DadosDaCota): Item {
  const quando = dataHoraEmBrasilia(dados.origem.tipo === "COPIA" ? dados.origem.geradoEm : dados.origem.lidoEm, e.intl);
  return {
    texto:
      dados.origem.tipo === "COPIA"
        ? `${e.t("extrato.origem.copia", { dataHora: quando })}. ${e.t("extrato.origem.explicaCopia")}`
        : e.t("extrato.origem.aoVivo", { dataHora: quando }),
  };
}

// ---------- o grupo: quantas contas preparadas tinham pelo menos o mínimo naquela foto ----------

type Grupo = { n: number; dataISO: string } | null;

/** `null`: a foto daquele número não está publicada com o site, ou não veio no formato. Nunca vira zero. */
async function contarGrupo(ctx: Contexto, snapshotId: number, minimo: bigint): Promise<Grupo> {
  try {
    const arquivo = await ctx.fotos.ler(snapshotId);
    if (arquivo === null || arquivo === undefined) return null;
    const foto = validarFoto(arquivo);
    if (foto.snapshotId !== snapshotId) return null;
    return { n: grupoDeAnonimato(foto, minimo), dataISO: foto.dataISO };
  } catch {
    return null;
  }
}

function blocoDoGrupo(e: Escrita, snapshotId: number, grupo: Grupo, frase: (g: { n: number; dataISO: string }) => string, pequeno: string): Bloco {
  const titulo = e.t("assistente.pedido.titulo.grupo");
  if (grupo === null) {
    return { id: "grupo", titulo, itens: [comSelo(e, e.t("assistente.pedido.grupoSemFoto", { foto: String(snapshotId) }), "NAO_CONFIRMADO")] };
  }
  const itens: Item[] = [{ texto: frase(grupo) }];
  if (grupo.n < GRUPO_MINIMO_DE_ANONIMATO) itens.push({ texto: pequeno });
  return { id: "grupo", titulo, itens };
}

// ---------- 1. preparar o pedido (para quem pede) ----------

type Previa =
  | { tipo: "OK"; dados: DadosDaCota; snapshotId: number; dataISO: string; precoCotaUSD6: bigint; cambioBRLporUSD6: bigint; minimo: bigint }
  | { tipo: "SEM_COPIA" }
  | { tipo: "SEM_PRECO" };

/** A foto mais recente que tem preço na cópia: a entrada de maior número em `cache.valores`. */
function ultimoValorDaCopia(cache: Cache): { snapshotId: number; valor: Cache["valores"][string] } | null {
  let ultimo: { snapshotId: number; valor: Cache["valores"][string] } | null = null;
  for (const [chave, valor] of Object.entries(cache.valores)) {
    if (!/^[1-9]\d{0,8}$/.test(chave) || typeof valor !== "object" || valor === null) continue;
    const snapshotId = Number(chave);
    if (ultimo === null || snapshotId > ultimo.snapshotId) ultimo = { snapshotId, valor };
  }
  return ultimo;
}

/** O mínimo em cotas com o preço e o câmbio da cópia: a mesma conta de `criarPedido`, sem o código do pedido. */
async function fazerPrevia(ctx: Contexto, valorBRL6: bigint, estrito: boolean): Promise<Previa> {
  const carga = await carregarDados(ctx.fonte);
  if (!carga.ok) return { tipo: "SEM_COPIA" };
  const ultimo = ultimoValorDaCopia(carga.dados.cache);
  if (ultimo === null || typeof ultimo.valor.dataISO !== "string" || !DATA_ISO.test(ultimo.valor.dataISO)) return { tipo: "SEM_PRECO" };
  try {
    const { precoCotaUSD6, cambioBRLporUSD6 } = precoECambio(ultimo.valor);
    const minimo = converterBRLparaCotas({ valorBRL6, precoCotaUSD6, cambioBRLporUSD6, estrito });
    return { tipo: "OK", dados: carga.dados, snapshotId: ultimo.snapshotId, dataISO: ultimo.valor.dataISO, precoCotaUSD6, cambioBRLporUSD6, minimo };
  } catch {
    return { tipo: "SEM_PRECO" };
  }
}

export async function prepararPedido(e: Escrita, ctx: Contexto, args: { motivo: Motivo; valor_reais: number }): Promise<Saida> {
  const { t } = e;
  const reais = BigInt(args.valor_reais);
  const estrito = motivoEhEstrito(args.motivo);
  if (estrito && reais < PISO_QUALIFICADO_REAIS) {
    return falha([blocoDeErro(e, "erro", t("assistente.pedido.titulo.recusado"), t("comprovante.falha.VALOR_BAIXO_PARA_QUALIFICADO"))]);
  }
  const valorBRL6 = reais * UM_REAL_BRL6;
  const previa = await fazerPrevia(ctx, valorBRL6, estrito);

  const blocos: Bloco[] = [
    blocoAviso(e, false),
    {
      id: "pedido",
      titulo: t("assistente.pedido.titulo.pedido"),
      itens: [
        {
          texto: t("provar.pedidoCurto", {
            comparacao: comparacaoDe(e, estrito),
            valor: formatarReais(valorBRL6, e.idioma),
            motivo: t(`comprovante.motivo.${args.motivo}`),
          }),
        },
      ],
    },
  ];

  if (previa.tipo === "OK") {
    blocos.push({
      id: "previa",
      titulo: t("assistente.pedido.titulo.previa"),
      itens: [
        // Preço e câmbio são da gestora: a conversão leva o selo dela, mesmo estando no registro.
        comSelo(e, fraseDaConversao(e, { ...previa, valorBRL6, estrito }), "INFORMADO", {
          sub: [itemDaCopia(e, previa.dados), { texto: t("extrato.valor.naoGarante") }],
        }),
        { texto: t("assistente.pedido.previa.leDeNovo") },
      ],
    });
    const grupo = await contarGrupo(ctx, previa.snapshotId, previa.minimo);
    blocos.push(
      blocoDoGrupo(
        e,
        previa.snapshotId,
        grupo,
        (g) => t("assistente.pedido.grupo", { n: g.n, data: formatarData(g.dataISO, e.idioma) }),
        t("assistente.pedido.grupoPequeno", { minimo: GRUPO_MINIMO_DE_ANONIMATO }),
      ),
    );
  } else {
    blocos.push({
      id: "previa",
      titulo: t("assistente.pedido.titulo.previa"),
      itens: [comSelo(e, t(previa.tipo === "SEM_COPIA" ? "assistente.pedido.previa.semCopia" : "assistente.pedido.previa.semPreco"), "NAO_CONFIRMADO")],
    });
  }

  const p = "assistente.pedido.passo";
  blocos.push(
    {
      id: "comoFazer",
      titulo: t("assistente.pedido.titulo.comoFazer"),
      itens: [
        {
          texto: t(`${p}.1`),
          links: link(t("assistente.pedido.linkPedir"), montarLinkDoPedir(ctx.origemDoSite, e.idioma, { motivo: args.motivo, reais })),
        },
        { texto: t(`${p}.2`, { botao: t("pedir.criar") }) },
        { texto: t(`${p}.3`) },
        { texto: t(`${p}.4`) },
        { texto: t("assistente.pedido.validade", { horas: horasDeValidade() }) },
        { texto: t("assistente.pedido.contato") },
        { texto: t("assistente.pedido.soOLink") },
      ],
    },
    ...blocosDaExplicacao(e, "link_seguro"),
    ...blocosDaExplicacao(e, "comprovante"),
  );

  // Sem a prévia, a resposta sai marcada como erro, mas o link continua: a página lê o preço sozinha.
  return previa.tipo === "OK" ? ok(blocos) : falha(blocos);
}

// ---------- 2. ler um pedido recebido (para quem vai comprovar) ----------

type Achado = { tipo: "PEDIDO"; codigo: string } | { tipo: "COMPROVANTE" } | { tipo: "LINK_DE_PEDIR" } | { tipo: "NADA" };

/**
 * Acha o código do pedido no texto recebido.
 *
 * PRIMEIRA COISA, antes de qualquer leitura: o texto é cortado no primeiro "&" e o resto é
 * descartado sem ser lido. O link do pedido pode trazer "&wa=<telefone>" ou "&email=<…>", e o
 * contato de quem pediu não pode ser lido, guardado, registrado nem devolvido (seção 4.6.1).
 *
 * Depois, o código é procurado em cada pedaço separado por espaço, um de cada vez, com o
 * `extrairCodigo` das telas: assim um número escrito depois do pedido nunca se junta a ele.
 */
export function acharPedido(texto: string): Achado {
  const corte = texto.indexOf("&");
  const semContato = corte < 0 ? texto : texto.slice(0, corte);
  const pedacos = semContato.split(/\s+/).filter((pedaco) => pedaco !== "");
  for (const pedaco of pedacos) {
    const codigo = extrairCodigo(pedaco);
    if (codigo?.tipo === "PEDIDO") return { tipo: "PEDIDO", codigo: codigo.codigo };
  }
  // Um comprovante (r1, r2), mesmo cortado: não é pedido, e o assistente não confere comprovante.
  if (pedacos.some((pedaco) => /(?:^|#)r[12]\./.test(pedaco))) return { tipo: "COMPROVANTE" };
  // Link "…/pedir#motivo=…": só abre a página de pedir já preenchida; o pedido ainda não existe.
  if (pedacos.some((pedaco) => pedaco.includes("#motivo="))) return { tipo: "LINK_DE_PEDIR" };
  return { tipo: "NADA" };
}

type Conferencia =
  | { tipo: "BATE"; precoCotaUSD6: bigint; cambioBRLporUSD6: bigint; corrigidoDepois: boolean }
  | { tipo: "NAO_BATE"; recalculado: bigint }
  | { tipo: "NAO_CONFERIDO"; motivo: "SEM_COPIA" | "SEM_VERSAO"; corrigidoDepois: boolean };

type ValorDaCopia = { versao: number; dataISO: string; precoCotaUSD6: string; cambioBRLporUSD6: string };

/**
 * O mínimo escrito no pedido é o que sai do preço e do câmbio publicados para aquela foto, NA
 * VERSÃO que o pedido guardou? A versão é procurada no histórico do valor (`historicoValor`) e,
 * sem histórico, no valor atual daquela foto quando a versão é a mesma. Sem a versão na cópia, a
 * resposta é "não foi possível conferir", nunca "não bate".
 */
function conferirMinimo(cache: Cache, p: PedidoEmNumeros): { conferencia: Conferencia; dataISO: string | null } {
  const ehValor = (v: unknown): v is ValorDaCopia => typeof v === "object" && v !== null && Number.isInteger((v as ValorDaCopia).versao);
  const historico = (Array.isArray(cache.historicoValor) ? cache.historicoValor : []).filter(
    (v) => ehValor(v) && v.snapshotId === p.snapshotId,
  );
  const bruto: unknown = cache.valores[String(p.snapshotId)];
  const atual = ehValor(bruto) ? bruto : null;
  const naVersao: ValorDaCopia | null = historico.find((v) => v.versao === p.versaoValor) ?? (atual?.versao === p.versaoValor ? atual : null);

  const versoes = [...historico.map((v) => v.versao), ...(atual ? [atual.versao] : [])];
  const corrigidoDepois = versoes.some((versao) => versao > p.versaoValor);
  const dataISO = [naVersao?.dataISO, atual?.dataISO, historico[0]?.dataISO].find((d): d is string => typeof d === "string" && DATA_ISO.test(d)) ?? null;

  if (naVersao === null) return { conferencia: { tipo: "NAO_CONFERIDO", motivo: "SEM_VERSAO", corrigidoDepois }, dataISO };
  try {
    const { precoCotaUSD6, cambioBRLporUSD6 } = precoECambio(naVersao);
    const recalculado = converterBRLparaCotas({ valorBRL6: p.valorBRL6, precoCotaUSD6, cambioBRLporUSD6, estrito: motivoEhEstrito(p.motivo) });
    return {
      conferencia: recalculado === p.minimo ? { tipo: "BATE", precoCotaUSD6, cambioBRLporUSD6, corrigidoDepois } : { tipo: "NAO_BATE", recalculado },
      dataISO,
    };
  } catch {
    // Preço da cópia fora do formato: não dá para refazer a conta, e isso não diz nada sobre o pedido.
    return { conferencia: { tipo: "NAO_CONFERIDO", motivo: "SEM_VERSAO", corrigidoDepois }, dataISO };
  }
}

function pedidoIlegivel(e: Escrita): Saida {
  const erro = blocoDeErro(e, "erro", e.t("assistente.pedido.titulo.ilegivel"), e.t("comprovante.falha.PEDIDO_MALFORMADO"));
  erro.itens.push({ texto: e.t("assistente.pedido.lido.comoColar") });
  return falha([erro]);
}

export async function lerPedidoRecebido(e: Escrita, ctx: Contexto, texto: string): Promise<Saida> {
  const { t } = e;
  const l = "assistente.pedido.lido";
  const achado = acharPedido(texto);

  if (achado.tipo === "COMPROVANTE") {
    return ok([
      {
        id: "naoEPedido",
        titulo: t("assistente.pedido.titulo.naoEPedido"),
        itens: [{ texto: t("comprovante.falha.E_UM_COMPROVANTE") }, { texto: t(`${l}.textoNaoGuardado`) }],
      },
      ...blocosDaExplicacao(e, "como_conferir"),
    ]);
  }
  if (achado.tipo === "LINK_DE_PEDIR") {
    return ok([
      {
        id: "naoEPedido",
        titulo: t("assistente.pedido.titulo.naoEPedido"),
        itens: [{ texto: t(`${l}.linkDePedir`) }, { texto: t(`${l}.textoNaoGuardado`) }],
      },
      ...blocosDaExplicacao(e, "como_comprovar"),
      ...blocosDaExplicacao(e, "link_seguro"),
    ]);
  }
  if (achado.tipo === "NADA") return pedidoIlegivel(e);

  let p: PedidoEmNumeros;
  let codigoDoLink: string;
  try {
    const pedido = decodificarPedido(achado.codigo);
    p = pedidoEmNumeros(pedido);
    // No link vai sempre o formato só com algarismos e pontos (p2), que as mensagens não quebram.
    codigoDoLink = codificarPedidoParaLink(pedido);
  } catch {
    return pedidoIlegivel(e);
  }

  const estrito = motivoEhEstrito(p.motivo);
  const comparacao = comparacaoDe(e, estrito);
  const foto = String(p.snapshotId);
  const versao = String(p.versaoValor);

  const carga = await carregarDados(ctx.fonte);
  const { conferencia, dataISO } = carga.ok
    ? conferirMinimo(carga.dados.cache, p)
    : { conferencia: { tipo: "NAO_CONFERIDO", motivo: "SEM_COPIA", corrigidoDepois: false } as Conferencia, dataISO: null };

  const emPalavras = { comparacao, valor: formatarReais(p.valorBRL6, e.idioma), motivo: t(`comprovante.motivo.${p.motivo}`) };
  const blocos: Bloco[] = [
    blocoAviso(e, false),
    {
      id: "pedido",
      titulo: t("assistente.pedido.titulo.recebido"),
      itens: [
        { texto: dataISO ? t("provar.pediram", { ...emPalavras, data: formatarData(dataISO, e.idioma) }) : t(`${l}.pediramSemData`, emPalavras) },
        ...(dataISO ? [] : [{ texto: t(`${l}.semData`, { foto }) }]),
        // As cotas inteiras, como na tela. Quando o mínimo não bate, ele sai mais abaixo com as seis
        // casas: arredondado, um mínimo adulterado para quase nada apareceria como "0 cotas".
        ...(conferencia.tipo === "NAO_BATE"
          ? []
          : [{ texto: t(`${l}.minimo`, { comparacao, cotas: cotasInteirasDoPedido(p.minimo, estrito, e.idioma), foto, versao }) }]),
        { texto: t(`${l}.restoNaoLido`) },
      ],
    },
  ];

  const titulo = t("assistente.pedido.titulo.conferencia");
  if (conferencia.tipo === "NAO_BATE") {
    blocos.push({
      id: "conferencia",
      titulo,
      itens: [
        comSelo(e, t(`${l}.naoBate`), "NAO_CONFIRMADO", {
          sub: [
            {
              // As seis casas, sem arredondar: uma diferença de uma unidade também aparece.
              texto: t(`${l}.diferenca`, {
                pedido: formatarUnidades(p.minimo, e.idioma),
                recalculado: formatarUnidades(conferencia.recalculado, e.idioma),
              }),
            },
          ],
        }),
      ],
    });
    // Sem link para comprovar: a orientação é não gerar o comprovante e avisar quem pediu.
    return falha([...blocos, ...blocosDaExplicacao(e, "link_seguro")]);
  }

  if (conferencia.tipo === "BATE") {
    const sub: Item[] = [];
    if (dataISO !== null && carga.ok) {
      sub.push({ texto: fraseDaConversao(e, { ...conferencia, valorBRL6: p.valorBRL6, minimo: p.minimo, estrito, dataISO }) }, itemDaCopia(e, carga.dados));
    }
    const itens: Item[] = [comSelo(e, t(`${l}.bate`), "INFORMADO", sub.length > 0 ? { sub } : {})];
    if (conferencia.corrigidoDepois) itens.push(comSelo(e, t("comprovante.aviso.VALOR_CORRIGIDO_DEPOIS"), "INFORMADO"));
    itens.push({ texto: t(`${l}.aparelhoConfere`) });
    blocos.push({ id: "conferencia", titulo, itens });
  } else {
    const itens: Item[] = [
      comSelo(e, conferencia.motivo === "SEM_COPIA" ? t(`${l}.naoConferidoSemCopia`) : t(`${l}.naoConferido`, { versao, foto }), "NAO_CONFIRMADO"),
    ];
    if (conferencia.corrigidoDepois) itens.push(comSelo(e, t(`${l}.corrigidoSemHistorico`), "INFORMADO"));
    itens.push({ texto: t(`${l}.aparelhoConfere`) });
    blocos.push({ id: "conferencia", titulo, itens });
  }

  // O grupo é contado pelo mínimo escrito no pedido, na foto do pedido. Quando o mínimo foi
  // conferido, vale a frase da tela ("pelo menos esse valor"); senão, a frase fala só em cotas.
  const grupo = await contarGrupo(ctx, p.snapshotId, p.minimo);
  blocos.push(
    blocoDoGrupo(
      e,
      p.snapshotId,
      grupo,
      (g) => (conferencia.tipo === "BATE" ? t("provar.grupo", { n: g.n }) : t(`${l}.grupoEmCotas`, { n: g.n, foto })),
      t("provar.grupoPequeno"),
    ),
  );

  const naoViu = "verificar.naoViu";
  blocos.push(
    {
      id: "abrir",
      titulo: t("assistente.pedido.titulo.abrir"),
      itens: [
        // Só o código do pedido vai no link: sem validade e sem contato.
        { texto: t(`${l}.abrir`, { botao: t("provar.gerar") }), links: link(t(`${l}.linkAbrir`), `${ctx.origemDoSite}/${e.idioma}/provar#${codigoDoLink}`) },
        { texto: t(`${l}.validade`, { horas: horasDeValidade() }) },
        { texto: t(`${l}.semConta`) },
        { texto: t("assistente.extrato.semComprovantePeloAssistente") },
      ],
    },
    {
      id: "oQueVaoSaber",
      titulo: t("assistente.pedido.titulo.oQueVaoSaber"),
      itens: [
        { texto: t("assistente.explicar.comprovante.mostra") },
        {
          texto: t("assistente.explicar.comprovante.naoViu"),
          sub: (["carteira", "saldo", "historico"] as const).map((item) => ({ texto: `${t(`${naoViu}.${item}`)}: ${t(`${naoViu}.oculto`)}` })),
        },
      ],
    },
    // "O que este comprovante não mostra", com o aviso dos vários pedidos, e "por que este link é seguro".
    ...blocosDaExplicacao(e, "comprovante").filter((b) => b.id === "naoMostra"),
    ...blocosDaExplicacao(e, "link_seguro"),
  );

  // Cópia fora do ar: a leitura do pedido saiu, mas a conferência não. Marcado como erro, com o link.
  return conferencia.tipo === "NAO_CONFERIDO" && conferencia.motivo === "SEM_COPIA" ? falha(blocos) : ok(blocos);
}

// ---------- 3. a foto do dia ----------

export async function fotoDoDia(e: Escrita, ctx: Contexto, numero: number | undefined): Promise<Saida> {
  const { t } = e;
  const titulo = t("assistente.foto.titulo");
  const ids = await ctx.fotos.ids();
  if (ids.length === 0) return falha([blocoDeErro(e, "erro", titulo, t("auditar.semFoto"))]);

  const id = numero ?? Math.max(...ids);
  const arquivo = await ctx.fotos.ler(id);
  if (arquivo === null || arquivo === undefined) {
    return falha([blocoDeErro(e, "erro", titulo, t("assistente.foto.naoExiste", { foto: String(id), lista: ids.join(", ") }))]);
  }

  let foto: Foto;
  try {
    foto = validarFoto(arquivo);
    if (foto.snapshotId !== id) throw new Error("arquivo de outra foto");
  } catch {
    return falha([blocoDeErro(e, "erro", t("extrato.erro.DADOS_INVALIDOS.titulo"), t("extrato.erro.DADOS_INVALIDOS.texto"))]);
  }

  // O explorador vem da cópia do registro. Com dados fictícios ele chega vazio, e sem a cópia não
  // há explorador: nos dois casos, nenhum link para a transação (nem link quebrado, nem inventado).
  const carga = await carregarDados(ctx.fonte);
  const explorador = carga.ok ? carga.dados.cache.rede.explorador : "";
  const txRaiz = (arquivo as { txRaiz?: unknown }).txRaiz;
  const data = formatarData(foto.dataISO, e.idioma);

  return ok([
    blocoAviso(e, false),
    {
      id: "foto",
      titulo,
      itens: [
        { texto: t("assistente.foto.oQueE") },
        // A lista é publicada pela gestora, e aqui ela só é repetida: selo de informação da gestora.
        comSelo(e, t("assistente.foto.dados", { foto: String(foto.snapshotId), data, bloco: String(foto.bloco), n: foto.folhas.length }), "INFORMADO", {
          links: [
            ...link(t("verificar.registro.foto", { data, foto: String(foto.snapshotId) }), typeof txRaiz === "string" ? linkDaTransacao(explorador, txRaiz) : null),
            ...link(t("auditar.foto.arquivo"), `${ctx.origemDoSite}${ctx.fotos.caminho(id)}`),
          ],
        }),
        { texto: t("assistente.foto.publicadas", { lista: ids.join(", ") }) },
      ],
    },
    {
      id: "auditar",
      titulo: t("explicador.auditar.titulo"),
      itens: [
        { texto: t("assistente.foto.naoRefaz") },
        { texto: t("explicador.auditar.texto"), links: link(t("explicador.auditar.botao"), `${ctx.origemDoSite}/${e.idioma}/auditar`) },
        { texto: t("assistente.foto.naPagina") },
      ],
    },
  ]);
}
