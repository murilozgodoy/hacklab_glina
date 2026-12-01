import { getTranslations } from "next-intl/server";
import { formatarCotas } from "@hacklab/nucleo";
import type { AnomaliaNaTela } from "./extrato";
import { encurtarEndereco } from "./formatar";
import s from "./cota.module.css";

function paramsDaAnomalia(a: AnomaliaNaTela, idioma: string): Record<string, string | number> {
  const p: Record<string, string | number> = { ...a.params };
  if (a.params["contraparte"]) p["contraparte"] = encurtarEndereco(a.params["contraparte"]);
  for (const nome of ["onChain", "reconstruido"]) {
    if (a.params[nome]) p[nome] = formatarCotas(a.params[nome], idioma);
  }
  // O catálogo escolhe a frase pela situação; "other" cobre qualquer valor novo.
  p["situacao"] = a.params["situacao"] ?? "other";
  p["dias"] = a.params["dias"] ?? "";
  return p;
}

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
                  {a.linkProva && (
                    <a href={a.linkProva} target="_blank" rel="noopener noreferrer">
                      {t("verRegistro")}
                      <span aria-hidden="true">&nbsp;↗</span>
                    </a>
                  )}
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
