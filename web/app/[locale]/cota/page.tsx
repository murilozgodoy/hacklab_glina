import type { Metadata } from "next";
import type { Endereco } from "@hacklab/nucleo";
import type { ReactNode } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { NoRegistro } from "@/components/NoRegistro";
import { fraseDoPasso, PASSOS, type Passo } from "../_explicador/ciclo";
import { AbrirAlvo } from "./AbrirAlvo";
import { Atencao } from "./Atencao";
import { Busca } from "./Busca";
import { eventosDaCarteira } from "./aoVivo";
import { ConferenciaAoVivo } from "./ConferenciaAoVivo";
import { ValorAoVivo } from "./ValorAoVivo";
import { moedaPadrao } from "./valorAgora";
import { CHAIN_ID_ESPERADO, carregarDados, escolherFonte, fonteDeDesenvolvimento, fonteSimulada, lerSimulacao, type Carga } from "./dados";
import { consultarCarteira, validarEndereco, type Consulta, type Extrato } from "./extrato";
import { dataHoraEmBrasilia, encurtarEndereco, hojeEmBrasilia, idiomaDosNumeros } from "./formatar";
import { HistoricoDoValor } from "./HistoricoDoValor";
import { linkDaCarteira, linkDoBloco, linkDoSaldo } from "./links";
import { LinhaDoTempo } from "./LinhaDoTempo";
import { Papeis } from "./Papeis";
import { Resumo } from "./Resumo";
import { Selo } from "./Selo";
import s from "./cota.module.css";

// Extrato da cota (seção 3.1): o produto principal do desafio D-5.
// A página é montada no servidor: o celular recebe tudo pronto, sem depender de JavaScript.

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "extrato" });
  return { title: t("titulo") };
}

/** RPCs da conferência ao vivo, os mesmos do /provar (.env.example). Vazio: sem conferência. */
// Só https (numa página https o navegador bloqueia http), salvo a rede local do Anvil.
const RPCS = [process.env.NEXT_PUBLIC_RPC_URL, process.env.NEXT_PUBLIC_RPC_URL_RESERVA].filter(
  (u): u is string => typeof u === "string" && /^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost)[:/])/.test(u),
);

function texto(v: string | string[] | undefined): string {
  return typeof v === "string" ? v : "";
}

export default async function Cota({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const consultaNaUrl = await searchParams;
  const t = await getTranslations("extrato");
  const idioma = idiomaDosNumeros(locale);

  const digitado = texto(consultaNaUrl["carteira"]);
  // Quem vem de um passo de "Como a cota funciona" traz ?passo=…: a tela explica o passo antes do exemplo.
  const passoPedido = texto(consultaNaUrl["passo"]);
  const passo = (PASSOS as readonly string[]).includes(passoPedido) ? (passoPedido as Passo) : null;
  // ?simular=fonte-fora ou ?simular=rede-errada: mostra a mensagem de erro, avisando que é simulação.
  const simular = lerSimulacao(consultaNaUrl["simular"]);
  const fonteBase = escolherFonte({ NODE_ENV: process.env.NODE_ENV, NEXT_PUBLIC_DADOS_DEV: process.env.NEXT_PUBLIC_DADOS_DEV });
  const fonte = fonteSimulada(simular, fonteBase);
  // Com os dados fictícios, os contratos não existem na rede: não há o que conferir ao vivo.
  const conferirNaRede = fonteBase !== fonteDeDesenvolvimento;
  // O endereço é conferido antes dos dados: erro de digitação aparece mesmo com a fonte fora do ar.
  const validacao = validarEndereco(digitado);
  const enderecoErrado = validacao.tipo !== "OK" && validacao.tipo !== "VAZIO";
  const carga = enderecoErrado ? null : await carregarDados(fonte);
  const deNovo = `/${locale}/cota${digitado ? `?carteira=${encodeURIComponent(digitado)}` : ""}`;
  const consulta = carga?.ok ? consultarCarteira(carga.dados, digitado, hojeEmBrasilia()) : null;
  const temResposta = consulta?.tipo === "EXTRATO" || consulta?.tipo === "SEM_EVENTOS";
  // A movimentação desta carteira que mostra o passo pedido, se ela tiver alguma.
  const doPasso = passo && consulta?.tipo === "EXTRATO" ? fraseDoPasso(consulta.extrato.frases, passo) : null;

  return (
    <main id="conteudo" className={s.pagina}>
      <h1 className={temResposta ? "so-leitor" : s.titulo}>{t("titulo")}</h1>
      {!temResposta && <p className={s.intro}>{t("intro")}</p>}
      {/* Quem veio de um passo do ciclo ("A cota nasce"…) lê primeiro o que é o passo. */}
      {passo && temResposta && <AvisoDoPasso passo={passo} locale={locale} temExemplo={doPasso !== null} />}
      {/* A consulta fica sempre no alto e aberta: o campo de endereço e as contas de exemplo (02/12). */}
      <Busca
        locale={locale}
        digitado={digitado}
        exemplos={fonte.exemplos}
        idErro={enderecoErrado ? "erro-carteira" : null}
        temResposta={temResposta}
        passo={passo}
      />

      {enderecoErrado ? (
        <Erro id="erro-carteira" titulo={t(`erro.${validacao.tipo}.titulo`)} texto={t(`erro.${validacao.tipo}.texto`)} />
      ) : carga === null || carga.ok ? (
        carga &&
        consulta && (
          <Resultado
            locale={locale}
            idioma={idioma}
            consulta={consulta}
            carga={carga}
            conferirNaRede={conferirNaRede}
            destaque={doPasso?.eventoId ?? null}
          />
        )
      ) : (
        <Erro titulo={t(`erro.${carga.erro}.titulo`)} texto={t(`erro.${carga.erro}.texto`)}>
          {simular && (
            <p className={s.acaoAviso} data-campo="simulacao">
              <strong>{t("simulacao.aviso")}</strong>
            </p>
          )}
          <p className={s.acaoAviso}>
            <Selo selo="NAO_CONFIRMADO" />
          </p>
          <p className={s.acaoAviso}>
            <a className="botao botao-secundario" href={deNovo}>
              {t("erro.tentarDeNovo")}
            </a>
          </p>
        </Erro>
      )}

      <Limites />
      <TestarErros locale={locale} />
    </main>
  );
}

/** O que é o passo de "Como a cota funciona" que trouxe a pessoa até esta consulta. */
async function AvisoDoPasso({ passo, locale, temExemplo }: { passo: Passo; locale: string; temExemplo: boolean }) {
  const t = await getTranslations("extrato.passo");
  const tp = await getTranslations("explicador.ciclo");
  return (
    <aside className={s.passoAviso} data-campo="passo" aria-labelledby="titulo-passo">
      <h2 id="titulo-passo">
        <span className={s.passoNumero} aria-hidden="true">
          {PASSOS.indexOf(passo) + 1}
        </span>
        {tp(`passo.${passo}.titulo`)}
      </h2>
      <p>{tp(`passo.${passo}.texto`)}</p>
      <p className={s.passoExemplo}>
        {t(temExemplo ? "exemplo" : "semExemplo")} <a href={`/${locale}/entenda#passo-${passo}`}>{t("todos")}</a>
      </p>
    </aside>
  );
}

/** O topo do cartão (seletor de moeda e valor) para um extrato com saldo lido e preço publicado; senão, null. */
function montarValorAoVivo(
  extrato: Extrato,
  o: { idioma: string; locale: string; decimals: number; rede: { rpcs: string[]; chainId: number; valorCota: Endereco; cotaToken: Endereco } | null },
): ((saldo: ReactNode, entenda: ReactNode) => ReactNode) | null {
  const { valor, saldo } = extrato;
  if (saldo.situacao !== "LIDO" || valor.situacao !== "PUBLICADO") return null;
  const copia = {
    snapshotId: valor.snapshotId,
    versao: valor.versao,
    dataISO: valor.dataISO,
    precoCotaUSD6: valor.precoCotaUSD6,
    cambioBRLporUSD6: valor.cambioBRLporUSD6,
    saldo: saldo.unidades,
  };
  return (saldoNaTela: ReactNode, entenda: ReactNode) => (
    <ValorAoVivo
      idioma={o.idioma}
      moedaInicial={moedaPadrao(o.locale)}
      carteira={extrato.carteira}
      decimals={o.decimals}
      copia={copia}
      rede={o.rede}
      entenda={entenda}
    >
      {saldoNaTela}
    </ValorAoVivo>
  );
}

// Para quem avalia: cada mensagem de erro que o guia do D-5 manda testar, a um toque.
async function TestarErros({ locale }: { locale: string }) {
  const t = await getTranslations("extrato.simulacao");
  const base = `/${locale}/cota`;
  const casos: [string, string][] = [
    ["invalido", `${base}?carteira=0x123`],
    ["semEventos", `${base}?carteira=0x0000000000000000000000000000000000000001`],
    ["redeErrada", `${base}?carteira=0x0000000000000000000000000000000000000001&simular=rede-errada`],
    ["foraDoAr", `${base}?carteira=0x0000000000000000000000000000000000000001&simular=fonte-fora`],
  ];
  return (
    <details className={s.glossario} data-campo="testar-erros">
      <summary>{t("titulo")}</summary>
      <p>{t("explica")}</p>
      <ul>
        {casos.map(([k, href]) => (
          <li key={k}>
            <a href={href}>{t(`casos.${k}`)}</a>
          </li>
        ))}
      </ul>
    </details>
  );
}

function Erro({ id, titulo, texto, children }: { id?: string; titulo: string; texto: string; children?: ReactNode }) {
  return (
    <div id={id} className={`caixa-aviso caixa-aviso-erro ${s.aviso}`} role="alert">
      <h2>{titulo}</h2>
      <p>{texto}</p>
      {children}
    </div>
  );
}

async function Resultado({
  locale,
  idioma,
  consulta,
  carga,
  conferirNaRede,
  destaque,
}: {
  locale: string;
  idioma: string;
  consulta: Consulta;
  carga: Extract<Carga, { ok: true }>;
  conferirNaRede: boolean;
  /** id da movimentação que mostra o passo pedido, se houver */
  destaque: string | null;
}) {
  const t = await getTranslations("extrato");
  const { dados } = carga;
  const { cache } = dados;
  const explorador = cache.rede.explorador.replace(/\/+$/, "");
  const quando = dataHoraEmBrasilia(dados.origem.tipo === "COPIA" ? dados.origem.geradoEm : dados.origem.lidoEm, idioma);

  switch (consulta.tipo) {
    case "VAZIO":
      return null;
    case "ENDERECO_INVALIDO":
    case "ENDERECO_COM_ERRO_DE_DIGITACAO":
    case "ENDERECO_ZERO":
    case "DADOS_INVALIDOS":
      return <Erro titulo={t(`erro.${consulta.tipo}.titulo`)} texto={t(`erro.${consulta.tipo}.texto`)} />;
    case "SEM_EVENTOS":
      return (
        <section className={s.vazio} role="status" aria-labelledby="titulo-vazio" data-campo="resultado-da-consulta">
          <h2 id="titulo-vazio">{t("semEventos.titulo")}</h2>
          <p>
            {t("semEventos.texto", { carteira: encurtarEndereco(consulta.carteira), dataHora: quando })}{" "}
            <NoRegistro href={linkDoBloco(explorador, cache.blocoFinal)} rotulo={t("links.copia")} compacto />
          </p>
          <p className={s.nota}>{t("semEventos.naoEErro")}</p>
          {conferirNaRede && RPCS.length > 0 && dados.origem.tipo === "COPIA" && (
            // A carteira pode ter recebido cotas depois da cópia.
            <ConferenciaAoVivo
              rpcs={RPCS}
              chainIdEsperado={CHAIN_ID_ESPERADO}
              carteira={consulta.carteira}
              cotaToken={cache.contratos.cotaToken}
              explorador={explorador}
              decimals={cache.decimals}
              copia={{ saldo: "0", bloqueada: false, blocoFinal: cache.blocoFinal }}
              daCopia={[]}
              idioma={idioma}
              linkDoSaldo={linkDoSaldo(explorador, cache.contratos.cotaToken, consulta.carteira)}
            />
          )}
          <NoRegistro href={linkDaCarteira(explorador, consulta.carteira)} rotulo={t("semEventos.link")} className={s.atalho} />
        </section>
      );
    case "EXTRATO":
      return (
        <ExtratoNaTela
          extrato={consulta.extrato}
          locale={locale}
          idioma={idioma}
          explorador={explorador}
          origem={
            dados.origem.tipo === "COPIA"
              ? t("origem.copia", { dataHora: quando })
              : t("origem.aoVivo", { dataHora: quando })
          }
          explicaOrigem={dados.origem.tipo === "COPIA" ? t("origem.explicaCopia") : null}
          pessoa={carga.exemplos.find((e) => e.carteira === consulta.extrato.carteira)?.chave ?? null}
          rede={cache.rede.nome}
          contrato={cache.contratos.cotaToken}
          daRede={conferirNaRede}
          destaque={destaque}
          papeis={<Papeis papeis={dados.papeis} explorador={explorador} contrato={cache.contratos.cotaToken} />}
          valorAoVivo={montarValorAoVivo(consulta.extrato, {
            idioma,
            locale,
            decimals: cache.decimals,
            // Só com dados reais e RPC configurado; sem isso, preço e saldo ficam os da cópia.
            rede:
              conferirNaRede && RPCS.length > 0 && cache.contratos.valorCota
                ? { rpcs: RPCS, chainId: CHAIN_ID_ESPERADO, valorCota: cache.contratos.valorCota, cotaToken: cache.contratos.cotaToken }
                : null,
          })}
          aoVivo={
            // Só com dados reais, RPC configurado e dados vindos da cópia (ADR 0026). Sem RPC, nada consulta a rede.
            conferirNaRede && RPCS.length > 0 && dados.origem.tipo === "COPIA" ? (
              <ConferenciaAoVivo
                rpcs={RPCS}
                chainIdEsperado={CHAIN_ID_ESPERADO}
                carteira={consulta.extrato.carteira}
                cotaToken={cache.contratos.cotaToken}
                explorador={explorador}
                decimals={cache.decimals}
                copia={{
                  saldo: consulta.extrato.saldo.situacao === "LIDO" ? consulta.extrato.saldo.unidades : null,
                  bloqueada: consulta.extrato.bloqueio !== null,
                  blocoFinal: cache.blocoFinal,
                }}
                daCopia={eventosDaCarteira(cache.eventos, consulta.extrato.carteira)}
                idioma={idioma}
                linkDoSaldo={consulta.extrato.links.saldo}
              />
            ) : null
          }
        />
      );
  }
}

async function ExtratoNaTela({
  extrato,
  locale,
  idioma,
  explorador,
  origem,
  explicaOrigem,
  rede,
  contrato,
  papeis,
  aoVivo,
  valorAoVivo,
  pessoa,
  daRede,
  destaque,
}: {
  extrato: Extrato;
  locale: string;
  idioma: string;
  explorador: string;
  origem: string;
  explicaOrigem: string | null;
  rede: string;
  contrato: string;
  papeis: ReactNode;
  aoVivo: ReactNode;
  /** Topo do cartão: seletor de moeda e valor, conferido o tempo todo (ValorAoVivo); recebe o saldo. */
  valorAoVivo: ((saldo: ReactNode, entenda: ReactNode) => ReactNode) | null;
  /** chave da conta de exemplo (aportes, bloqueio...), ou null para uma carteira digitada */
  pessoa: string | null;
  /** os dados vêm da rede de teste (e não dos arquivos fictícios de desenvolvimento) */
  daRede: boolean;
  /** id da movimentação que mostra o passo pedido: aparece em evidência, logo abaixo do resumo */
  destaque: string | null;
}) {
  const t = await getTranslations("extrato");
  const semComprovante = {
    SEM_SALDO: "comprovar.semSaldo",
    NAO_CONFERE: "comprovar.naoConfere",
    SEM_CADEADO: "comprovar.semCadeado",
    BLOQUEADA: "comprovar.bloqueada",
  } as const;
  return (
    <div className={s.extrato}>
      <AbrirAlvo />
      {/* De quem é a conta, com o endereço: os números abaixo são desta carteira, lidos do registro. */}
      <div className={s.topo} data-campo="resultado-da-consulta">
        <div className={s.pessoa} data-campo="pessoa">
          <p className={s.pessoaNome}>
            {pessoa ? t("exemplo.conta", { nome: t(`exemplo.${pessoa}.nome`) }) : t("exemplo.semNome")}
            <span className={s.pessoaEndereco} title={extrato.carteira}>
              {" · "}
              {encurtarEndereco(extrato.carteira)}
            </span>
          </p>
          {pessoa && <p className={s.pessoaSituacao}>{t(`exemplo.${pessoa}.situacao`)}</p>}
        </div>
        <Resumo extrato={extrato} idioma={idioma} valorAoVivo={valorAoVivo} />
        {/* Só com os dados da rede: com os arquivos de desenvolvimento, a frase não seria verdade. */}
        {daRede && (
          <p className={s.lido} data-campo="lido-da-rede">
            {t("lido", { rede })} {origem}. <NoRegistro href={extrato.links.contrato} rotulo={t("contrato.link")} />
          </p>
        )}
      </div>
      <Atencao anomalias={extrato.anomalias} idioma={idioma} />
      {extrato.podeComprovar && (
        // O próximo passo, à vista, sem precisar rolar o extrato inteiro. <a> comum (ADR 0011);
        // a carteira vai no fragmento e sem Referer (seção 5.2).
        // Caderneta (02/12): o botão fica fixo no pé da tela enquanto a pessoa lê o extrato inteiro.
        <div className={s.barraComprovar} data-campo="barra-comprovar">
          <a
            className="botao botao-primario"
            href={`/${locale}/provar#carteira=${extrato.carteira}`}
            referrerPolicy="no-referrer"
            rel="noreferrer"
          >
            {t("comprovar.curto")}
          </a>
          <p className={s.dicaComprovar}>{t("comprovar.dica")}</p>
        </div>
      )}
      <LinhaDoTempo frases={extrato.frases} idioma={idioma} destaque={destaque} />
      {/* Endereço, origem dos dados e quem pode mexer nas cotas: para quem quer auditar. */}
      <details className={s.recolhido}>
        <summary>{t("maisSobre")}</summary>
        {/* A conferência ao vivo é para quem audita: fica aqui, fora da leitura da Maria. */}
        {aoVivo}
        {/* O histórico do valor repete as linhas de preço da lista: fica aqui, para quem audita. */}
        {extrato.historicoValor && <HistoricoDoValor fotos={extrato.historicoValor} idioma={idioma} />}
        <div className={s.cabecalho}>
          <p className={s.conta}>
            <span className={s.rotulo}>{t("carteira.rotulo")}</span>
            <span className={s.mono} title={extrato.carteira}>
              {encurtarEndereco(extrato.carteira)}
            </span>
            <NoRegistro href={extrato.links.carteira} rotulo={t("carteira.link")} />
          </p>
          <p className={s.origem} title={explicaOrigem ?? undefined}>
            {origem}
            {/* A cópia leu até este bloco: o atalho mostra o bloco no registro público. */}
            <NoRegistro href={extrato.links.copia} rotulo={t("links.copia")} compacto />
          </p>
          <p className={s.contrato}>
            {t("contrato.texto", { contrato: encurtarEndereco(contrato), rede })}
            <NoRegistro href={extrato.links.contrato} rotulo={t("contrato.link")} compacto />
          </p>
        </div>
        {papeis}
      </details>

      {/* Com o botão fixo no pé, o fim do extrato só fala quando não dá para comprovar, e diz por quê. */}
      {!extrato.podeComprovar && (
      <section className={s.comprovar} aria-labelledby="titulo-comprovar">
        <h2 id="titulo-comprovar">{t("comprovar.titulo")}</h2>
        {extrato.podeComprovar ? (
          <>
            <p>{t("comprovar.texto")}</p>
            {/*
              <a> comum, nunca next/link nem router.push: /provar precisa de carregamento completo (ADR 0011).
              A carteira vai no fragmento (#), que o navegador não envia ao servidor, e sem Referer:
              nenhuma chamada ao servidor durante /provar leva o endereço (seção 5.2).
            */}
            <a
              className="botao botao-primario"
              href={`/${locale}/provar#carteira=${extrato.carteira}`}
              referrerPolicy="no-referrer"
              rel="noreferrer"
            >
              {t("comprovar.botao")}
            </a>
          </>
        ) : (
          extrato.semComprovante && <p>{t(semComprovante[extrato.semComprovante])}</p>
        )}
      </section>
      )}
    </div>
  );
}

async function Limites() {
  const t = await getTranslations("extrato");
  return (
    <>
      <details className={s.recolhido}>
        <summary id="titulo-limites">{t("limites.titulo")}</summary>
        <div className={s.limites}>
          <div className={s.sim}>
            <h3 className={s.rotulo}>{t("limites.sim.titulo")}</h3>
            <ul>
              {["1", "2", "3"].map((i) => (
                <li key={i}>{t(`limites.sim.${i}`)}</li>
              ))}
            </ul>
          </div>
          <div className={s.nao}>
            <h3 className={s.rotulo}>{t("limites.nao.titulo")}</h3>
            <p className={s.limitesExplica}>{t("limites.nao.explica")}</p>
            <ul>
              {["1", "2", "3", "4"].map((i) => (
                <li key={i}>{t(`limites.nao.${i}`)}</li>
              ))}
            </ul>
          </div>
        </div>
      </details>
      <details className={s.glossario}>
        <summary>{t("glossario.titulo")}</summary>
        <ul>
          {["cota", "registro", "carteira", "regulamento"].map((k) => (
            <li key={k}>{t(`glossario.${k}`)}</li>
          ))}
        </ul>
      </details>
    </>
  );
}
