import { getTranslations, setRequestLocale } from "next-intl/server";
import { exemplosDoCiclo, PASSOS } from "./_explicador/ciclo";
import { carregarDados, escolherFonte } from "./cota/dados";
import { hojeEmBrasilia } from "./cota/formatar";
import s from "./_explicador/explicador.module.css";

// Página inicial (Caderneta, 02/12): uma tela, uma porta. A pergunta do desafio, o extrato da Maria
// e a demonstração guiada. O ciclo da cota aparece como um índice curto que leva às linhas reais do
// extrato; a explicação longa (comparativo, selos, limites) mora em /entenda.

export default async function Inicio({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("explicador");
  const tc = await getTranslations("comum.demo");

  const fonte = escolherFonte({ NODE_ENV: process.env.NODE_ENV, NEXT_PUBLIC_DADOS_DEV: process.env.NEXT_PUBLIC_DADOS_DEV });
  const carga = await carregarDados(fonte);
  const exemplos = exemplosDoCiclo(carga.ok ? carga.dados : null, hojeEmBrasilia());
  // O botão principal abre direto o extrato de uma conta de exemplo: um toque, nada para digitar.
  const primeiroExemplo = carga.ok ? carga.exemplos[0]?.carteira : undefined;
  const hrefExtrato = primeiroExemplo ? `/${locale}/cota?carteira=${primeiroExemplo}` : `/${locale}/cota`;
  const hrefDemo = `${hrefExtrato}${primeiroExemplo ? "&" : "?"}demo=1`;

  return (
    <main id="conteudo" className={s.inicio}>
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
          <a className={s.demo} href={hrefDemo} data-link="demo">
            <span>{tc("entrar")}</span>
            <span className={s.demoDica}>{tc("entrarDica")}</span>
          </a>
        </div>
      </section>

      <section className={s.indice} aria-labelledby="titulo-ciclo">
        <h2 id="titulo-ciclo">{t("ciclo.titulo")}</h2>
        <ol>
          {PASSOS.map((passo, i) => {
            const exemplo = exemplos[passo];
            return (
              <li key={passo}>
                <span className={s.indiceNumero} aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <h3>{t(`ciclo.passo.${passo}.titulo`)}</h3>
                  <p>{t(`ciclo.passo.${passo}.texto`)}</p>
                  {exemplo?.frase && (
                    <a href={`/${locale}/cota?carteira=${exemplo.carteira}#evento-${exemplo.frase.eventoId}`}>
                      {t("verNoExtrato")}
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Quem pede e quem recebe um comprovante têm a própria porta, sem disputar com a da Maria. */}
      <section className={s.portas} aria-label={t("portas.pedir")}>
        <p>
          {t("portas.pedir")} <a href={`/${locale}/pedir`}>{t("portas.pedirLink")}</a>
        </p>
        <p>
          {/* <a> comum: /verificar precisa de carregamento completo (ADR 0011). */}
          {t("portas.conferir")} <a href={`/${locale}/verificar`}>{t("portas.conferirLink")}</a>
        </p>
        <p>
          <a href={`/${locale}/entenda`}>{t("entender")}</a>
          {" · "}
          {/* <a> comum: /auditar é uma página isolada (ADR 0011). */}
          <a href={`/${locale}/auditar`} data-link="auditar">
            {t("auditarCurto")}
          </a>
        </p>
      </section>
    </main>
  );
}
