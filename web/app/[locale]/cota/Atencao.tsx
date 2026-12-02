import { getTranslations } from "next-intl/server";
import { NoRegistro } from "@/components/NoRegistro";
import type { AnomaliaNaTela } from "./extrato";
import { paramsDaAnomalia } from "./formatar";
import s from "./cota.module.css";

export async function Atencao({ anomalias, idioma }: { anomalias: AnomaliaNaTela[]; idioma: string }) {
  const t = await getTranslations("extrato.atencao");
  return (
    <section className={s.secao} aria-labelledby="titulo-atencao">
      <h2 id="titulo-atencao" className={s.secaoTitulo}>
        {t("titulo")}
        {anomalias.length > 0 && <span className={s.contagem}>{anomalias.length}</span>}
      </h2>
      {anomalias.length === 0 ? (
        <p className={s.tranquilo}>{t("nenhum")}</p>
      ) : (
        <>
          <p className={s.secaoIntro}>{t("intro")}</p>
          <ul className={s.lista}>
            {anomalias.map((a) => (
              <li key={a.id} id={`atencao-${a.id}`} className={s.atencaoItem}>
                <p>{t(`tipo.${a.tipo}`, paramsDaAnomalia(a, idioma))}</p>
                <div className={s.movPe}>
                  <NoRegistro href={a.linkProva} rotulo={t("verRegistro")} />
                  {a.ancora && <a href={`#${a.ancora}`}>{t("verNaLinha")}</a>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
