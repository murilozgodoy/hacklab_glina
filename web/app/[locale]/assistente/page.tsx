import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ehIdioma } from "@/lib/assistente/catalogo";
import { descreverFerramentas } from "@/lib/assistente/ferramentas";
import { metadadosDaTela } from "@/lib/metadados";
import { EnderecoDoConector, Experimente } from "./Experimente";
import s from "./assistente.module.css";

// "Pergunte ao seu assistente": mostra, sem conta nenhuma, o que um assistente de IA recebe quando
// está ligado a este extrato (as mesmas frases, selos e links da /cota) e como ligar o seu.
// O site continua sem IA: os botões chamam a rota /api/mcp, que só lê e não guarda nada.
// Página comum, sem COOP/COEP: aqui não roda o motor do comprovante.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return metadadosDaTela(locale, "assistente.pagina");
}

export default async function Assistente({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const idioma = ehIdioma(locale) ? locale : "pt";
  const t = await getTranslations("assistente.pagina");
  const tp = await getTranslations("assistente.explicar.privacidade");
  const te = await getTranslations("extrato");
  // A lista sai das próprias ferramentas do conector, no idioma da página: nunca fica desatualizada.
  const ferramentas = descreverFerramentas(idioma);

  return (
    <main id="conteudo" className={s.pagina}>
      <header className={s.abertura}>
        <h1>{t("titulo")}</h1>
        <p className={s.chamada}>{t("oQueE.1")}</p>
        <p>{t("oQueE.2")}</p>
        <p className={s.apoio}>{t("oQueE.3")}</p>
      </header>

      <section className={s.experimente} aria-labelledby="titulo-experimente">
        <h2 id="titulo-experimente">{t("experimente.titulo")}</h2>
        <p>{t("experimente.intro")}</p>
        <Experimente idioma={idioma} />
      </section>

      <section className={`cartao ${s.secao}`} aria-labelledby="titulo-ligar">
        <h2 id="titulo-ligar">{t("ligar.titulo")}</h2>
        <ol className={s.passos}>
          <li>{t("ligar.1")}</li>
          <li>
            {t("ligar.2")}
            <EnderecoDoConector idioma={idioma} />
          </li>
          <li>{t("ligar.3", { nome: te("exemplo.aportes.nome") })}</li>
        </ol>
        <p className={s.apoio}>{t("ligar.conta")}</p>
      </section>

      <section className={`cartao ${s.secao}`} aria-labelledby="titulo-nao-faz">
        <h2 id="titulo-nao-faz">{t("naoFaz.titulo")}</h2>
        <ul className={s.lista}>
          {(["comprovante", "numeros", "resumo"] as const).map((item) => (
            <li key={item}>{t(`naoFaz.${item}`)}</li>
          ))}
        </ul>
        {/* <a> comum, como os outros links entre telas. */}
        <p>
          <a className="botao botao-secundario" href={`/${locale}/cota`} data-link="extrato">
            {te("busca.botao")}
          </a>
        </p>
      </section>

      <section className={`cartao ${s.secao}`} aria-labelledby="titulo-privacidade">
        <h2 id="titulo-privacidade">{tp("titulo")}</h2>
        <ul className={s.lista}>
          {(["1", "2", "3", "4"] as const).map((n) => (
            <li key={n}>{tp(n)}</li>
          ))}
        </ul>
      </section>

      {/* O nome técnico (o padrão do conector) só aparece aqui dentro (seção 4.2 do CLAUDE.md). */}
      <details className={`cartao ${s.comoFunciona}`} data-campo="como-funciona">
        <summary>{t("comoFunciona.titulo")}</summary>
        <ul className={s.lista}>
          {(["padrao", "leitura", "semIA", "menu"] as const).map((item) => (
            <li key={item}>{t(`comoFunciona.${item}`)}</li>
          ))}
        </ul>
        <h3>{t("comoFunciona.ferramentas")}</h3>
        <dl className={s.ferramentas}>
          {ferramentas.map((f) => (
            <div key={f.nome}>
              <dt>{f.titulo}</dt>
              <dd>{f.descricao}</dd>
            </div>
          ))}
        </dl>
      </details>
    </main>
  );
}
