import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Icone, type NomeIcone } from "@/components/Icone";

// Explicador do ciclo de vida da cota (seção 3.2): parte central, não enfeite.
// Responde à pergunta do card: como a cota nasce, muda de mão, é resgatada, e como conferir sozinho.

const passos: { chave: string; icone: NomeIcone }[] = [
  { chave: "nasce", icone: "nasce" },
  { chave: "muda", icone: "muda" },
  { chave: "bloqueio", icone: "bloqueio" },
  { chave: "resgate", icone: "resgate" },
  { chave: "confere", icone: "confere" },
];

const selos: { chave: string; classe: string; icone: NomeIcone }[] = [
  { chave: "comprovado", classe: "selo-comprovado", icone: "certo" },
  { chave: "informado", classe: "selo-informado", icone: "informado" },
  { chave: "naoConfirmado", classe: "selo-nao-confirmado", icone: "alerta" },
];

export default async function Inicio({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("inicio");

  return (
    <main id="conteudo">
      <section aria-labelledby="titulo">
        <p className="rotulo">{t("rotulo")}</p>
        <h1 id="titulo">{t("titulo")}</h1>
        <p className="chamada">{t("subtitulo")}</p>
        <div className="acoes">
          <Link className="botao botao-primario" href="/cota">
            <Icone nome="extrato" />
            {t("verMinhaCota")}
          </Link>
          {/* <a> comum: /verificar precisa de carregamento completo (seção 5.2) */}
          <a className="botao botao-secundario" href={`/${locale}/verificar`}>
            <Icone nome="confere" />
            {t("verificar")}
          </a>
        </div>
      </section>

      <section className="secao" aria-labelledby="ciclo">
        <h2 id="ciclo">{t("ciclo.titulo")}</h2>
        <p>{t("ciclo.intro")}</p>
        <ol className="ciclo">
          {passos.map(({ chave, icone }) => (
            <li key={chave}>
              <span className="ciclo-icone">
                <Icone nome={icone} />
              </span>
              <div>
                <h3>{t(`ciclo.${chave}.titulo`)}</h3>
                <p>{t(`ciclo.${chave}.texto`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="secao" aria-labelledby="registro">
        <h2 id="registro">{t("registro.titulo")}</h2>
        <p>{t("registro.intro")}</p>
        <div className="prova-grade">
          <div className="cartao prova-sim">
            <h3>
              <Icone nome="certo" />
              {t("registro.sim.titulo")}
            </h3>
            <ul>
              <li>{t("registro.sim.1")}</li>
              <li>{t("registro.sim.2")}</li>
              <li>{t("registro.sim.3")}</li>
            </ul>
          </div>
          <div className="cartao prova-nao">
            <h3>
              <Icone nome="nao" />
              {t("registro.nao.titulo")}
            </h3>
            <ul>
              <li>{t("registro.nao.1")}</li>
              <li>{t("registro.nao.2")}</li>
              <li>{t("registro.nao.3")}</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="secao" aria-labelledby="selos">
        <h2 id="selos">{t("selos.titulo")}</h2>
        <p>{t("selos.intro")}</p>
        <ul className="selos">
          {selos.map(({ chave, classe, icone }) => (
            <li key={chave}>
              <span className={`selo ${classe}`}>
                <Icone nome={icone} tamanho={18} />
                {t(`selos.${chave}.nome`)}
              </span>
              <p>{t(`selos.${chave}.texto`)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="secao cartao" aria-labelledby="comprovar">
        <h2 id="comprovar">{t("comprovar.titulo")}</h2>
        <p>{t("comprovar.texto")}</p>
        <Link className="botao botao-primario" href="/cota">
          {t("comprovar.botao")}
          <Icone nome="seta" />
        </Link>
      </section>
    </main>
  );
}
