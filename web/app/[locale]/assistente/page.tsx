import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Palco } from "@/components/Palco";
import { ehIdioma } from "@/lib/assistente/catalogo";
import { descreverFerramentas } from "@/lib/assistente/ferramentas";
import { metadadosDaTela } from "@/lib/metadados";
import { EnderecoDoConector, Experimente } from "./Experimente";
import s from "./assistente.module.css";

// "Pergunte ao seu assistente": mostra, sem conta nenhuma, o que um assistente de IA recebe quando
// está ligado a este extrato (as mesmas frases, selos e links da /cota) e como ligar o seu.
// O site continua sem IA: os botões chamam a rota /api/mcp, que só lê e não guarda nada.
// Página comum, sem COOP/COEP: aqui não roda o motor do comprovante.
// Desenho do sistema visual v3 (02/12): título e frase no topo, cartões brancos sobre o fundo neutro.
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
  // A descrição de cada uma é escrita para a IA; na tela vai uma linha curta escrita para gente.
  const ferramentas = descreverFerramentas(idioma).map((f) => {
    const chave = `comoFunciona.ferramenta.${f.nome}`;
    return { nome: f.nome, titulo: f.titulo, linha: t.has(chave) ? t(chave) : f.descricao };
  });

  return (
    <main id="conteudo" className={s.pagina}>
      <Palco pose="explicando">
        <h1>{t("titulo")}</h1>
        <p>{t("oQueE.1")}</p>
      </Palco>

      {/* O que a pessoa precisa saber antes de tocar: duas linhas, como o menu da página inicial. */}
      <ul className={`${s.menu} ${s.fatos}`}>
        <li className={s.fato}>
          <span className={s.icone} aria-hidden="true">
            ≡
          </span>
          <p>{t("oQueE.2")}</p>
        </li>
        <li className={s.fato}>
          <span className={s.icone} aria-hidden="true">
            ○
          </span>
          <p>{t("oQueE.3")}</p>
        </li>
      </ul>

      <section className={s.experimente} aria-labelledby="titulo-experimente">
        <h2 id="titulo-experimente" className={s.secaoTitulo}>
          {t("experimente.titulo")}
        </h2>
        <p className={s.secaoIntro}>{t("experimente.intro")}</p>
        <Experimente idioma={idioma} />
      </section>

      <section className={`cartao ${s.secao}`} aria-labelledby="titulo-ligar">
        <h2 id="titulo-ligar">{t("ligar.titulo")}</h2>
        <ol className={s.passos}>
          <li>
            <span>{t("ligar.1")}</span>
          </li>
          <li>
            <span>{t("ligar.2")}</span>
            <EnderecoDoConector idioma={idioma} />
          </li>
          <li>
            <span>{t("ligar.3", { nome: te("exemplo.aportes.nome") })}</span>
          </li>
        </ol>
        <p className={s.apoio}>{t("ligar.conta")}</p>
      </section>

      <section className={`cartao ${s.secao}`} aria-labelledby="titulo-nao-faz">
        <h2 id="titulo-nao-faz">{t("naoFaz.titulo")}</h2>
        <ul className={s.naoFaz}>
          {(["comprovante", "numeros", "resumo"] as const).map((item) => (
            <li key={item}>{t(`naoFaz.${item}`)}</li>
          ))}
        </ul>
        {/* <a> comum, como os outros links entre telas. */}
        <p className={s.acao}>
          <a className="botao botao-secundario" href={`/${locale}/cota`} data-link="extrato">
            {te("busca.botao")}
          </a>
        </p>
      </section>

      <section className={`cartao ${s.secao}`} aria-labelledby="titulo-privacidade">
        <h2 id="titulo-privacidade">{tp("titulo")}</h2>
        <ul className={s.pontos}>
          {(["1", "2", "3", "4"] as const).map((n) => (
            <li key={n}>{tp(n)}</li>
          ))}
        </ul>
      </section>

      {/* O nome técnico (o padrão do conector) só aparece aqui dentro (seção 4.2 do CLAUDE.md). */}
      <details className={`cartao ${s.comoFunciona}`} data-campo="como-funciona">
        <summary>
          <span>{t("comoFunciona.titulo")}</span>
          <span className={s.seta} aria-hidden="true">
            ›
          </span>
        </summary>
        <ul className={s.pontos}>
          {(["padrao", "leitura", "semIA", "menu"] as const).map((item) => (
            <li key={item}>{t(`comoFunciona.${item}`)}</li>
          ))}
        </ul>
        <h3>{t("comoFunciona.ferramentas")}</h3>
        <dl className={s.ferramentas}>
          {ferramentas.map((f) => (
            <div key={f.nome}>
              <dt>{f.titulo}</dt>
              <dd>{f.linha}</dd>
            </div>
          ))}
        </dl>
      </details>
    </main>
  );
}
