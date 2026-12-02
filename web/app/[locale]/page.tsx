import { getTranslations, setRequestLocale } from "next-intl/server";
import { paramsParaTela } from "@hacklab/nucleo";
import { exemplosDoCiclo, PASSOS, unidadesDoBruto, type ExemploDoPasso, type Passo } from "./_explicador/ciclo";
import { LINHAS_DO_COMPARATIVO, O_QUE_NAO_MUDA } from "./_explicador/comparativo";
import { NoRegistro } from "@/components/NoRegistro";
import { carregarDados, escolherFonte, fonteDeDesenvolvimento } from "./cota/dados";
import { TabelaBruta } from "./cota/Bruto";
import { dataHoraLonga, encurtarEndereco, hojeEmBrasilia, idiomaDosNumeros } from "./cota/formatar";
import { Selo } from "./cota/Selo";
import { linkDeProva, linkDoCodigo } from "./verificar/registro";
import c from "./cota/cota.module.css";
import s from "./_explicador/explicador.module.css";

// Explicador do ciclo de vida da cota (seção 3.2): parte central, não enfeite. Responde à
// pergunta do card do D-5: como a cota nasce, muda de mão, é resgatada, e como conferir sozinho.
// Cada passo mostra uma movimentação real dos dados, com a mesma frase da /cota.

/**
 * Poses da Lina (kit oficial do Hacklab, web/public/lina/ORIGEM.txt). Reduzidas sem cortar nem
 * mudar proporções ou cores. Tamanho na tela: metade do arquivo, para ficar nítida em tela de alta densidade.
 */
const POSE: Record<Passo, string> = {
  nasce: "cofrinho",
  muda: "comparando",
  bloqueio: "alerta",
  resgate: "explicando",
  confere: "prancheta",
};

export default async function Inicio({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("explicador");
  const te = await getTranslations("extrato");
  const idioma = idiomaDosNumeros(locale);

  const fonte = escolherFonte({ NODE_ENV: process.env.NODE_ENV, NEXT_PUBLIC_DADOS_DEV: process.env.NEXT_PUBLIC_DADOS_DEV });
  // Dados de desenvolvimento são fictícios: nenhum atalho leva ao explorador (contratos e
  // transações não existem lá). Com os dados da rede, cada dado mostrado leva à sua fonte.
  const desenvolvimento = fonte === fonteDeDesenvolvimento;
  const carga = await carregarDados(fonte);
  // As regras do contrato da cota, no código publicado e verificado (bloco do comparativo).
  const linkDasRegras = carga.ok
    ? linkDoCodigo({
        desenvolvimento,
        explorador: carga.dados.cache.rede.explorador,
        chainId: carga.dados.cache.rede.chainId,
        contrato: carga.dados.cache.contratos.cotaToken,
      })
    : null;
  const exemplos = exemplosDoCiclo(carga.ok ? carga.dados : null, hojeEmBrasilia());
  const decimals = carga.ok ? carga.dados.cache.decimals : 6;
  // O botão principal abre direto o extrato de uma conta de exemplo: um toque, nada para digitar.
  const primeiroExemplo = carga.ok ? carga.exemplos[0]?.carteira : undefined;
  const hrefExtrato = primeiroExemplo ? `/${locale}/cota?carteira=${primeiroExemplo}` : `/${locale}/cota`;

  return (
    <main id="conteudo" className={c.pagina}>
      <section className={s.abertura} aria-labelledby="titulo">
        {/* eslint-disable-next-line @next/next/no-img-element -- imagem local pequena (25 KB) */}
        <img className={s.linaAbertura} src="/lina/lina-ola.webp" width={220} height={330} alt="" />
        <h1 id="titulo" className={s.titulo}>
          {t("titulo")}
        </h1>
        <p className={s.subtitulo}>{t("subtitulo")}</p>
        <div className={s.acoes}>
          <a className="botao botao-primario" href={hrefExtrato}>
            {t("verExtrato")}
          </a>
          {/* <a> comum: /verificar precisa de carregamento completo (ADR 0011). */}
          <a className="botao botao-secundario" href={`/${locale}/verificar`}>
            {t("verificar")}
          </a>
        </div>
      </section>

      <section className={c.secao} aria-labelledby="titulo-ciclo">
        <h2 id="titulo-ciclo" className={c.secaoTitulo}>
          {t("ciclo.titulo")}
        </h2>
        <p className={c.secaoIntro}>{t("ciclo.intro")}</p>
        <ol className={s.passos}>
          {PASSOS.map((passo, i) => (
            <PassoDoCiclo
              key={passo}
              numero={i + 1}
              passo={passo}
              exemplo={exemplos[passo]}
              locale={locale}
              idioma={idioma}
              decimals={decimals}
              desenvolvimento={desenvolvimento}
            />
          ))}
        </ol>
      </section>

      {/* Comparativo lado a lado (card do D-5): empilhado no celular, duas colunas no computador. */}
      <section className={c.secao} aria-labelledby="titulo-comparativo">
        <h2 id="titulo-comparativo" className={c.secaoTitulo}>
          {t("comparativo.titulo")}
        </h2>
        <p className={c.secaoIntro}>{t("comparativo.intro")}</p>
        <div className={s.comparativo}>
          {/* Rótulos das colunas: só no computador. No celular, cada resposta traz o próprio rótulo. */}
          <div className={s.compCabecalho} aria-hidden="true">
            <p className={s.compColuna}>{t("comparativo.colunas.sempre")}</p>
            <p className={`${s.compColuna} ${s.compColunaRegistro}`}>{t("comparativo.colunas.registro")}</p>
          </div>
          {LINHAS_DO_COMPARATIVO.map((linha) => (
            <div key={linha} className={s.compLinha}>
              <h3 className={s.compPergunta}>{t(`comparativo.linhas.${linha}.pergunta`)}</h3>
              <div className={s.compCelulas}>
                <div className={s.compSempre}>
                  <p className={s.compRotulo}>{t("comparativo.colunas.sempre")}</p>
                  <p className={s.compTexto}>{t(`comparativo.linhas.${linha}.sempre`)}</p>
                </div>
                <div className={s.compRegistro}>
                  <p className={s.compRotulo}>{t("comparativo.colunas.registro")}</p>
                  <p className={s.compTexto}>{t(`comparativo.linhas.${linha}.registro`)}</p>
                  {/* "Quem pode mexer" está escrito no código do contrato: o atalho leva até ele. */}
                  {linha === "mexer" && linkDasRegras && (
                    <p className={s.compTexto} data-campo="regras-do-contrato">
                      <NoRegistro href={linkDasRegras} rotulo={t("comparativo.regras")} />
                    </p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className={s.naoMuda}>
          <h3 className={s.compPergunta}>{t("comparativo.naoMuda.titulo")}</h3>
          <p className={s.compTexto}>{t("comparativo.naoMuda.explica")}</p>
          <ul>
            {O_QUE_NAO_MUDA.map((item) => (
              <li key={item}>{t(`comparativo.naoMuda.${item}`)}</li>
            ))}
          </ul>
          <p className={s.compTexto}>{t("comparativo.naoMuda.direitos")}</p>
        </div>

        <div className={s.compFecho}>
          <p>{t("comparativo.fecho.texto")}</p>
          {/* <a> comum, como os outros links entre telas do explicador. */}
          <a className="botao botao-secundario" href={hrefExtrato}>
            {t("comparativo.fecho.link")}
          </a>
        </div>
      </section>

      <section className={c.secao} aria-labelledby="titulo-selos">
        <h2 id="titulo-selos" className={c.secaoTitulo}>
          {t("selos.titulo")}
        </h2>
        <p className={c.secaoIntro}>{t("selos.intro")}</p>
        <dl className={s.selos}>
          {(["COMPROVADO", "INFORMADO", "NAO_CONFIRMADO"] as const).map((selo) => (
            <div key={selo} className={s.seloLinha}>
              <dt>
                <Selo selo={selo} />
              </dt>
              <dd>{t(`selos.${selo}`)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <details className={c.recolhido}>
        <summary id="titulo-limites">{te("limites.titulo")}</summary>
        <div className={c.limites}>
          <div className={c.sim}>
            <h3 className={c.rotulo}>{te("limites.sim.titulo")}</h3>
            <ul>
              {["1", "2", "3"].map((n) => (
                <li key={n}>{te(`limites.sim.${n}`)}</li>
              ))}
            </ul>
          </div>
          <div className={c.nao}>
            <h3 className={c.rotulo}>{te("limites.nao.titulo")}</h3>
            <p className={c.limitesExplica}>{te("limites.nao.explica")}</p>
            <ul>
              {["1", "2", "3", "4"].map((n) => (
                <li key={n}>{te(`limites.nao.${n}`)}</li>
              ))}
            </ul>
          </div>
        </div>
      </details>

      <section className={c.comprovar} aria-labelledby="titulo-comprovar">
        <h2 id="titulo-comprovar">{t("comprovar.titulo")}</h2>
        <p>{t("comprovar.texto")}</p>
        <a className="botao botao-primario" href={`/${locale}/cota`}>
          {t("comprovar.botao")}
        </a>
      </section>

      {/* <a> comum: /auditar é uma página isolada e precisa de carregamento completo (ADR 0011). */}
      <section className={c.comprovar} aria-labelledby="titulo-auditar">
        <h2 id="titulo-auditar">{t("auditar.titulo")}</h2>
        <p>{t("auditar.texto")}</p>
        <a className="botao botao-secundario" href={`/${locale}/auditar`} data-link="auditar">
          {t("auditar.botao")}
        </a>
      </section>

      {/* Opcional: o que um assistente de IA recebe quando está ligado a este extrato. <a> comum. */}
      <section className={c.comprovar} aria-labelledby="titulo-assistente">
        <h2 id="titulo-assistente">{t("assistente.titulo")}</h2>
        <p>{t("assistente.texto")}</p>
        <a className="botao botao-secundario" href={`/${locale}/assistente`} data-link="assistente">
          {t("assistente.botao")}
        </a>
      </section>
    </main>
  );
}

async function PassoDoCiclo({
  numero,
  passo,
  exemplo,
  locale,
  idioma,
  decimals,
  desenvolvimento,
}: {
  numero: number;
  passo: Passo;
  exemplo: ExemploDoPasso | null;
  locale: string;
  idioma: string;
  decimals: number;
  desenvolvimento: boolean;
}) {
  const t = await getTranslations("explicador.ciclo");
  const raiz = await getTranslations();
  const f = exemplo?.frase;
  const params = f ? paramsParaTela(f.params, idioma) : {};
  if (f && typeof f.params["contraparte"] === "string") params["contraparte"] = encurtarEndereco(f.params["contraparte"]);
  const quantidade = f?.bruto.find((b) => b.trecho === "quantidade");
  const conta = quantidade ? unidadesDoBruto(quantidade.valor, decimals) : null;
  // A transação da movimentação no explorador: data, quantidade e contraparte da frase estão lá.
  const prova = linkDeProva(f?.linkProva, desenvolvimento);

  return (
    <li className={s.passo} id={`passo-${passo}`}>
      <div className={s.numero} aria-hidden="true">
        {numero}
      </div>
      <div className={s.corpo}>
        <h3 className={s.passoTitulo}>{t(`passo.${passo}.titulo`)}</h3>

        <figure className={s.fala}>
          {/* eslint-disable-next-line @next/next/no-img-element -- imagem local pequena (10 KB) */}
          <img className={s.lina} src={`/lina/lina-${POSE[passo]}.webp`} width={80} height={120} alt="" loading="lazy" />
          <blockquote>
            <p>{t(`passo.${passo}.texto`)}</p>
          </blockquote>
          {/* Quem fala é a Lina: dito ao leitor de tela, sem repetir o nome na vista a cada passo. */}
          <figcaption className="so-leitor">{t("lina")}</figcaption>
        </figure>

        {f && exemplo ? (
          // Recolhido: a fala da Lina já explica o passo; o exemplo do extrato abre no toque.
          <details className={`${s.camadas} ${c.recolhido}`}>
            <summary>{t("verExemplo")}</summary>
            <div className={s.linhaExtrato}>
              {f.params["dataHora"] && (
                <p className={c.movData}>
                  <time dateTime={f.params["dataHora"]}>{dataHoraLonga(f.params["dataHora"], idioma)}</time>
                </p>
              )}
              <p className={c.movTexto}>{raiz(f.chave, params)}</p>
              <p className={s.selo}>
                <Selo selo={f.selo} />
              </p>
            </div>

            <details className={c.bruto}>
              <summary>{t("noRegistro")}</summary>
              <TabelaBruta frase={f} />
              {conta && (
                <p className={c.movNota}>
                  {t("conta", {
                    unidades: conta.unidades,
                    cotas: paramsParaTela({ quantidade: conta.cotas }, idioma)["quantidade"] as string,
                  })}{" "}
                  <NoRegistro compacto href={prova} rotulo={t("contaNoRegistro")} />
                </p>
              )}
            </details>

            <div className={c.movPe}>
              <a href={`/${locale}/cota?carteira=${exemplo.carteira}#evento-${f.eventoId}`}>{t("verNaCarteira")}</a>
              <NoRegistro href={prova} rotulo={t("verRegistro")} />
            </div>
          </details>
        ) : (
          <p className={c.nota}>{t("semExemplo")}</p>
        )}
      </div>
    </li>
  );
}
