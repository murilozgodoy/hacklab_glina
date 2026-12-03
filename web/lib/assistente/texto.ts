// Dados -> blocos (frase, selo, link). Cada frase sai do mesmo catálogo e dos mesmos auxiliares da
// tela /cota, para o assistente receber exatamente o que a página mostra. Aqui não se calcula nada:
// os números chegam prontos do núcleo e do extrato.ts.
import { formatarMoeda6, paramsParaTela } from "@hacklab/nucleo/tradutor";
import { valorEmBRL6 } from "@hacklab/nucleo";
import type { Selo } from "@hacklab/nucleo";
import type { ErroDaFonte } from "@/app/[locale]/cota/dados";
import {
  tipoParaALina,
  trechoUsado,
  type DadosDaCota,
  type Extrato,
  type FotoDoValor,
  type FraseNaTela,
  type MotivoSemComprovante,
  type RegistroDoValor,
} from "@/app/[locale]/cota/extrato";
import {
  dataCurta,
  dataHoraEmBrasilia,
  dataHoraLonga,
  encurtarEndereco,
  moeda6,
  paramsDaAnomalia,
  paramsDaFrase,
  paramsDaVariacao,
} from "@/app/[locale]/cota/formatar";
import { linkDaCarteira, linkDoBloco, linkDoCodigo, linkDosEventos } from "@/app/[locale]/cota/links";
import { unidadesDoBruto } from "@/app/[locale]/_explicador/ciclo";
import type { Bloco, Idioma, Item, Link, Tradutor } from "./tipos";

/** O que cada função de texto recebe: o tradutor, o idioma da rota e o idioma do Intl. */
export type Escrita = { t: Tradutor; idioma: Idioma; intl: string; origemDoSite: string };

const link = (rotulo: string, href: string | null | undefined): Link[] => (href ? [{ rotulo, href }] : []);

function comSelo(e: Escrita, texto: string, selo: Selo, extra: Partial<Item> = {}): Item {
  return { texto, selo, seloTexto: e.t("assistente.rotulo.selo", { selo: e.t(`extrato.selo.${selo}`) }), ...extra };
}

const ficticio = (e: Escrita) => `${e.t("comum.ficticio.etiqueta")} ${e.t("comum.ficticio.extra")}. ${e.t("comum.ficticio.investimento")}`;

/** Aviso que abre toda resposta com dados: fictícios, de quem as frases falam e "repita como está". */
export function blocoAviso(e: Escrita, completo = true): Bloco {
  const itens: Item[] = [{ texto: ficticio(e) }];
  if (completo) itens.push({ texto: e.t("assistente.aviso.pontoDeVista") }, { texto: e.t("assistente.aviso.repita") });
  return { id: "aviso", titulo: e.t("assistente.aviso.titulo"), itens };
}

/** "O que o registro público confirma e o que ele não tem como confirmar" (seção 3.3). */
export function blocoLimites(e: Escrita): Bloco {
  const t = (chave: string) => e.t(`extrato.limites.${chave}`);
  return {
    id: "limites",
    titulo: t("titulo"),
    itens: [
      { texto: t("sim.titulo"), sub: ["1", "2", "3"].map((n) => ({ texto: t(`sim.${n}`) })) },
      { texto: t("nao.titulo"), sub: [...["1", "2", "3", "4"].map((n) => ({ texto: t(`nao.${n}`) })), { texto: t("nao.explica") }] },
    ],
  };
}

export function blocoDeErro(e: Escrita, id: string, titulo: string, texto: string): Bloco {
  return { id, titulo, itens: [comSelo(e, texto, "NAO_CONFIRMADO")] };
}

export function erroDaFonte(e: Escrita, erro: ErroDaFonte): Bloco {
  return blocoDeErro(e, "erro", e.t(`extrato.erro.${erro}.titulo`), e.t(`extrato.erro.${erro}.texto`));
}

/**
 * Cotas em texto exato ("1505.5", como o núcleo escreve com `unidadesParaCotas`) -> unidades mínimas.
 * Só manipulação de texto e BigInt: nada de ponto flutuante. Texto fora do formato vira `null`.
 */
export function cotasEmUnidades(cotas: string, decimals: number): bigint | null {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(cotas);
  if (!m || (m[2] ?? "").length > decimals) return null;
  return BigInt(m[1]!) * 10n ** BigInt(decimals) + BigInt((m[2] ?? "").padEnd(decimals, "0") || "0");
}

/** O preço em uso no "valor estimado" do extrato: serve para dizer quanto o saldo de cada linha vale por ele. */
export type PrecoEmUso = { precoCotaUSD6: string; cambioBRLporUSD6: string; dataISO: string; decimals: number };

/**
 * "Pelo preço publicado para <data>, esse saldo vale cerca de R$ X": a mesma conta do valor estimado
 * (`valorEmBRL6` do núcleo), em reais inteiros. Não é o valor pago nem o do dia da movimentação.
 * Sem preço, com saldo ilegível ou valendo menos de R$ 1, não há frase.
 */
function saldoEmReais(e: Escrita, saldoEmCotas: string, preco: PrecoEmUso): Item | null {
  const unidades = cotasEmUnidades(saldoEmCotas, preco.decimals);
  if (unidades === null || !/^\d+$/.test(preco.precoCotaUSD6) || !/^\d+$/.test(preco.cambioBRLporUSD6)) return null;
  let brl6: bigint;
  try {
    brl6 = valorEmBRL6(unidades, BigInt(preco.precoCotaUSD6), BigInt(preco.cambioBRLporUSD6));
  } catch {
    return null;
  }
  if (brl6 < 1_000_000n) return null;
  return comSelo(
    e,
    e.t("assistente.extrato.saldoEmReais", {
      data: dataCurta(preco.dataISO, e.intl),
      valor: formatarMoeda6(brl6.toString(), "BRL", e.intl, { inteiro: true }),
    }),
    "INFORMADO",
  );
}

/** Uma movimentação da linha do tempo: número, data, frase, selo, link e os complementos, cada um com o seu selo. */
export function itemDaFrase(e: Escrita, f: FraseNaTela, numero: number, preco: PrecoEmUso | null = null): Item {
  const frase = e.t(f.chave, paramsDaFrase(f.params, e.intl));
  const dataHora = f.params["dataHora"] ? dataHoraLonga(f.params["dataHora"], e.intl) : "";
  const texto = dataHora
    ? e.t("assistente.rotulo.movimentacao", { numero, dataHora, frase })
    : e.t("assistente.rotulo.movimentacaoSemData", { numero, frase });
  const sub: Item[] = (f.complementos ?? []).map((c) => comSelo(e, e.t(c.chave, paramsDaFrase(c.params, e.intl)), c.selo));
  if (f.params["saldoDepois"] !== undefined) {
    sub.push({ texto: e.t("extrato.linha.saldoDepois", paramsParaTela({ quantidade: f.params["saldoDepois"] }, e.intl)) });
    // A linha do valor da cota já diz quanto as cotas valiam naquele momento: não ganha outro número.
    const emReais = preco !== null && !f.chave.startsWith("evento.valor.") ? saldoEmReais(e, f.params["saldoDepois"], preco) : null;
    if (emReais) sub.push(emReais);
  }
  if (!f.confirmada) sub.push({ texto: `${e.t("extrato.linha.aguardando")}. ${e.t("extrato.linha.aguardandoExplica")}` });
  if (f.chave.startsWith("evento.tentativa.")) sub.push({ texto: e.t("extrato.linha.tentativa") });
  return comSelo(e, texto, f.selo, { links: link(e.t("extrato.linha.verRegistro"), f.linkProva), ...(sub.length > 0 ? { sub } : {}) });
}

function blocoDaConta(e: Escrita, carteira: string, exemplo: string | null, dados: DadosDaCota, linkCopia: string | null): Bloco {
  const explorador = dados.cache.rede.explorador.replace(/\/+$/, "");
  const quando = dataHoraEmBrasilia(dados.origem.tipo === "COPIA" ? dados.origem.geradoEm : dados.origem.lidoEm, e.intl);
  const itens: Item[] = [];
  if (exemplo !== null) {
    const nome = e.t(`extrato.exemplo.${exemplo}.nome`);
    itens.push({
      texto: `${e.t("extrato.exemplo.conta", { nome })}. ${e.t(`extrato.exemplo.${exemplo}.situacao`)} ${e.t("extrato.exemplo.aviso")}.`,
    });
  }
  itens.push({
    texto: e.t("assistente.conta.endereco", { carteira }),
    links: link(e.t("extrato.semEventos.link"), linkDaCarteira(explorador, carteira)),
  });
  itens.push({
    texto:
      dados.origem.tipo === "COPIA"
        ? `${e.t("extrato.origem.copia", { dataHora: quando })}. ${e.t("extrato.origem.explicaCopia")}`
        : e.t("extrato.origem.aoVivo", { dataHora: quando }),
    links: link(e.t("extrato.links.copia"), linkCopia),
  });
  return { id: "conta", titulo: e.t("assistente.extrato.titulo.conta"), itens };
}

function blocoDoSaldo(e: Escrita, extrato: Extrato): Bloco {
  const { saldo, links } = extrato;
  const t = (chave: string, valores?: Record<string, string | number>) => e.t(`extrato.saldo.${chave}`, valores);
  if (saldo.situacao !== "LIDO") {
    const texto = `${t("naoLido")}. ${t("naoLidoTexto", paramsParaTela({ quantidade: saldo.reconstruidoCotas }, e.intl))}`;
    return { id: "saldo", titulo: t("rotulo"), itens: [comSelo(e, texto, saldo.selo)] };
  }
  const cotas = paramsParaTela({ quantidade: saldo.cotas }, e.intl);
  const historico = paramsParaTela({ quantidade: saldo.reconstruidoCotas }, e.intl);
  const nota = saldo.confereHistorico
    ? t("confere")
    : t("naoConfere", { contrato: cotas["quantidade"]!, nContrato: cotas["n"]!, historico: historico["quantidade"]!, nHistorico: historico["n"]! });
  return {
    id: "saldo",
    titulo: t("rotulo"),
    itens: [comSelo(e, t("cotas", cotas), saldo.selo, { links: link(e.t("extrato.links.saldo"), links.saldo), sub: [{ texto: nota }] })],
  };
}

function blocoDoValor(e: Escrita, extrato: Extrato): Bloco {
  const { valor, links } = extrato;
  const t = (chave: string, valores?: Record<string, string | number>) => e.t(`extrato.valor.${chave}`, valores);
  if (valor.situacao !== "PUBLICADO") {
    const texto = `${t("indisponivel")}. ${valor.motivo === "SEM_SALDO" ? t("semSaldo") : t("ausente")}`;
    return { id: "valor", titulo: t("rotulo"), itens: [comSelo(e, texto, valor.selo)] };
  }
  const sub: Item[] = [
    {
      texto: `${t("texto", {
        preco: moeda6(valor.precoCotaUSD6, "USD", e.intl),
        cambio: moeda6(valor.cambioBRLporUSD6, "BRL", e.intl),
        data: dataCurta(valor.dataISO, e.intl),
      })} ${t("naoGarante")}`,
    },
  ];
  if (valor.variacao) {
    const p = paramsDaVariacao(valor.variacao, valor.dataISO, e.intl);
    const partes = [t(`variacao.${valor.variacao.chave}`, p)];
    if (valor.variacao.comparadoComCorrecaoPosterior) partes.push(t("variacao.comValorCorrigido", p));
    partes.push(t("variacao.naoPromete"));
    sub.push(
      comSelo(e, partes.join(" "), valor.variacao.selo, {
        links: link(t("variacao.linkAnterior", { dataAnterior: dataCurta(valor.variacao.dataISOAnterior, e.intl) }), links.valorAnterior),
      }),
    );
  }
  if (valor.diasDeAtraso > 1) sub.push({ texto: t("atrasado", { dias: valor.diasDeAtraso }) });
  if (valor.corrigido) {
    sub.push(comSelo(e, valor.motivoCorrecao ? t("corrigidoComMotivo", { motivo: valor.motivoCorrecao }) : t("corrigido"), "INFORMADO"));
  }
  return {
    id: "valor",
    titulo: t("rotulo"),
    itens: [comSelo(e, moeda6(valor.brl6, "BRL", e.intl), valor.selo, { links: link(e.t("extrato.links.valor"), links.valor), sub })],
  };
}

const SEM_COMPROVANTE: Record<MotivoSemComprovante, string> = {
  SEM_SALDO: "semSaldo",
  NAO_CONFERE: "naoConfere",
  SEM_CADEADO: "semCadeado",
  BLOQUEADA: "bloqueada",
};

/** O extrato inteiro de uma carteira, na ordem da tela: conta, saldo, valor, bloqueio, movimentações, atenção, comprovar, limites. */
export function blocosDoExtrato(e: Escrita, extrato: Extrato, exemplo: string | null, dados: DadosDaCota): Bloco[] {
  const preco: PrecoEmUso | null =
    extrato.valor.situacao === "PUBLICADO"
      ? {
          precoCotaUSD6: extrato.valor.precoCotaUSD6,
          cambioBRLporUSD6: extrato.valor.cambioBRLporUSD6,
          dataISO: extrato.valor.dataISO,
          decimals: dados.cache.decimals,
        }
      : null;
  const blocos: Bloco[] = [blocoAviso(e), blocoDaConta(e, extrato.carteira, exemplo, dados, extrato.links.copia), blocoDoSaldo(e, extrato), blocoDoValor(e, extrato)];

  if (extrato.bloqueio) {
    const texto = extrato.bloqueio.motivo
      ? e.t("extrato.bloqueada.comMotivo", { motivo: extrato.bloqueio.motivo })
      : e.t("extrato.bloqueada.semMotivo");
    blocos.push({
      id: "bloqueio",
      titulo: e.t("extrato.bloqueada.titulo"),
      itens: [
        comSelo(e, texto, "INFORMADO", {
          links: link(e.t("extrato.links.bloqueio"), extrato.links.bloqueio?.tipo === "BLOQUEIO" ? extrato.links.bloqueio.href : null),
        }),
      ],
    });
  }

  blocos.push({
    id: "movimentacoes",
    titulo: e.t("extrato.linha.titulo"),
    itens:
      extrato.frases.length === 0
        ? [{ texto: e.t("extrato.linha.vazia") }]
        : [
            { texto: e.t("extrato.linha.intro") },
            ...(preco ? [{ texto: e.t("assistente.extrato.valorDasLinhas", { data: dataCurta(preco.dataISO, e.intl) }) }] : []),
            ...extrato.frases.map((f, n) => itemDaFrase(e, f, n + 1, preco)),
            { texto: e.t("assistente.extrato.maisDetalhes") },
          ],
  });

  blocos.push({
    id: "atencao",
    titulo: e.t("extrato.atencao.titulo"),
    itens:
      extrato.anomalias.length === 0
        ? [{ texto: e.t("extrato.atencao.nenhum") }]
        : [
            { texto: e.t("extrato.atencao.intro") },
            ...extrato.anomalias.map((a) => ({
              texto: e.t(`extrato.atencao.tipo.${a.tipo}`, paramsDaAnomalia(a, e.intl)),
              links: link(e.t("extrato.atencao.verRegistro"), a.linkProva),
            })),
          ],
  });

  blocos.push({
    id: "comprovar",
    titulo: e.t("assistente.extrato.titulo.comprovar"),
    itens: extrato.podeComprovar
      ? [
          {
            texto: e.t("extrato.comprovar.texto"),
            links: link(e.t("assistente.extrato.linkComprovar"), `${e.origemDoSite}/${e.idioma}/provar#carteira=${extrato.carteira}`),
          },
          { texto: e.t("assistente.extrato.semComprovantePeloAssistente") },
        ]
      : [{ texto: e.t(`extrato.comprovar.${SEM_COMPROVANTE[extrato.semComprovante ?? "SEM_SALDO"]}`) }],
  });

  blocos.push(blocoLimites(e), blocoDaPagina(e, extrato.carteira));
  return blocos;
}

export function blocoDaPagina(e: Escrita, carteira: string): Bloco {
  return {
    id: "pagina",
    titulo: e.t("assistente.extrato.titulo.pagina"),
    itens: [
      {
        texto: e.t("assistente.extrato.linkPagina"),
        links: link(e.t("assistente.extrato.linkPagina"), `${e.origemDoSite}/${e.idioma}/cota?carteira=${carteira}`),
      },
    ],
  };
}

/** Conta sem nenhuma movimentação: resposta própria, que não é erro nem zero. */
export function blocosSemEventos(e: Escrita, carteira: string, exemplo: string | null, dados: DadosDaCota): Bloco[] {
  const explorador = dados.cache.rede.explorador.replace(/\/+$/, "");
  const quando = dataHoraEmBrasilia(dados.origem.tipo === "COPIA" ? dados.origem.geradoEm : dados.origem.lidoEm, e.intl);
  return [
    blocoAviso(e, false),
    blocoDaConta(e, carteira, exemplo, dados, linkDoBloco(explorador, dados.cache.blocoFinal)),
    {
      id: "semEventos",
      titulo: e.t("extrato.semEventos.titulo"),
      itens: [
        { texto: e.t("extrato.semEventos.texto", { carteira: encurtarEndereco(carteira), dataHora: quando }) },
        { texto: e.t("extrato.semEventos.naoEErro") },
      ],
    },
    blocoLimites(e),
    blocoDaPagina(e, carteira),
  ];
}

/** Leitura em duas camadas: a frase e, ao lado, a movimentação como o registro público a guarda. */
export function blocosDoRegistro(e: Escrita, f: FraseNaTela, numero: number, decimals: number): Bloco[] {
  const deValor = f.chave.startsWith("evento.valor.");
  const linhas: Item[] = f.bruto.map((b) => ({
    bruto: true,
    texto: e.t("assistente.bruto.linha", {
      campo: b.campo,
      valor: b.valor,
      trecho: e.t(`extrato.bruto.trecho.${trechoUsado(f, b.trecho) ? b.trecho : "nenhum"}`),
    }),
  }));
  const itens: Item[] = [{ texto: e.t(deValor ? "extrato.bruto.explicaValor" : "extrato.bruto.explica") }, ...linhas];
  const quantidade = deValor ? undefined : f.bruto.find((b) => b.trecho === "quantidade");
  const conta = quantidade ? unidadesDoBruto(quantidade.valor, decimals) : null;
  if (conta) {
    const p = paramsParaTela({ quantidade: conta.cotas }, e.intl);
    itens.push({ texto: e.t("explicador.ciclo.conta", { unidades: conta.unidades, cotas: String(p["quantidade"]) }) });
  }
  const tipo = tipoParaALina(f.chave);
  const blocos: Bloco[] = [
    blocoAviso(e, false),
    { id: "frase", titulo: e.t("extrato.linha.titulo"), itens: [itemDaFrase(e, f, numero)] },
    { id: "bruto", titulo: e.t("extrato.bruto.abrir"), itens },
  ];
  if (tipo !== null) blocos.push({ id: "lina", titulo: e.t("extrato.lina.rotulo"), itens: [{ texto: e.t(`extrato.lina.${tipo}`) }] });
  return blocos;
}

/** Histórico do valor da cota: tudo informado pela gestora (selo amarelo), versão por versão. */
export function blocoDoHistoricoDoValor(e: Escrita, fotos: FotoDoValor[] | null): Bloco {
  const t = (chave: string, valores?: Record<string, string | number>) => e.t(`extrato.historico.${chave}`, valores);
  if (fotos === null) return { id: "valorDaCota", titulo: t("titulo"), itens: [{ texto: e.t("assistente.fundo.semHistorico") }] };
  const vale = (r: RegistroDoValor) => ({
    preco: formatarMoeda6(r.precoCotaUSD6, "USD", e.intl),
    cambio: formatarMoeda6(r.cambioBRLporUSD6, "BRL", e.intl),
  });
  return {
    id: "valorDaCota",
    titulo: t("titulo"),
    itens: [
      { texto: t("intro") },
      comSelo(e, t("naoComprova"), "INFORMADO"),
      ...fotos.map((foto) => {
        const cabecalho = [t("foto", { data: dataCurta(foto.dataISO, e.intl) }), t("versao", { versao: foto.atual.versao })];
        if (foto.corrigido) cabecalho.push(t("corrigido"));
        const sub: Item[] = [];
        if (foto.corrigido) sub.push({ texto: foto.atual.motivo ? t("motivo", { motivo: foto.atual.motivo }) : t("semMotivo") });
        for (const r of foto.registros) {
          const texto = t(r.tipo === "PUBLICADO" ? "publicacao" : "correcao", { ...vale(r), versao: r.versao, dataHora: dataHoraLonga(r.dataHora, e.intl) });
          sub.push({
            texto: r.confirmada ? texto : `${texto} (${e.t("extrato.linha.aguardando")})`,
            links: link(t("verRegistro"), r.linkProva),
          });
        }
        return comSelo(e, `${cabecalho.join(" · ")}: ${t("vale", vale(foto.atual))}`, foto.selo, { sub });
      }),
    ],
  };
}

const ORDEM_DOS_PAPEIS = ["EMISSOR", "COMPLIANCE", "ADMIN"] as const;

/** "Quem pode mexer nas cotas": o que cada papel pode fazer e quais carteiras o têm. */
export function blocoDosPapeis(e: Escrita, dados: DadosDaCota): Bloco {
  const t = (chave: string) => e.t(`extrato.papeis.${chave}`);
  const explorador = dados.cache.rede.explorador.replace(/\/+$/, "");
  const contrato = dados.cache.contratos.cotaToken;
  const { papeis } = dados;
  const itens: Item[] = [{ texto: t("intro") }];
  for (const papel of ORDEM_DOS_PAPEIS) {
    const item: Item = { texto: `${t(`${papel}.nome`)}: ${t(`${papel}.texto`)}` };
    if (papeis) {
      const carteiras = papeis[papel];
      item.sub = [
        {
          texto: `${t("quem")} ${carteiras.length === 0 ? t("ninguem") : carteiras.join(", ")}`,
          links: carteiras.flatMap((c) => link(e.t("extrato.links.papel"), linkDaCarteira(explorador, c))),
        },
      ];
    }
    itens.push(item);
  }
  if (!papeis) itens.push({ texto: t("semDados") });
  itens.push({
    texto: e.t("extrato.contrato.texto", { contrato, rede: dados.cache.rede.nome }),
    links: [
      ...link(e.t("extrato.contrato.link"), linkDoCodigo(explorador, contrato)),
      ...(papeis ? link(e.t("extrato.links.mudancasDePapel"), linkDosEventos(explorador, contrato)) : []),
    ],
  });
  return { id: "papeis", titulo: t("titulo"), itens };
}
