import { getTranslations } from "next-intl/server";
import { formatarCotas } from "@hacklab/nucleo";
import { Icone } from "@/components/Icone";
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
    <section className="secao" aria-labelledby="titulo-atencao">
      <h2 id="titulo-atencao">{t("titulo")}</h2>
      {anomalias.length === 0 ? (
        <p className={s.tranquilo}>
          <Icone nome="certo" />
          {t("nenhum")}
        </p>
      ) : (
        <>
          <p>{t("intro")}</p>
          <ul className={s.atencao}>
            {anomalias.map((a) => (
              <li key={a.id} id={`atencao-${a.id}`} className={`cartao ${s.alerta}`}>
                <Icone nome="alerta" />
                <div>
                  <p>{t(`tipo.${a.tipo}`, paramsDaAnomalia(a, idioma))}</p>
                  <div className={s.acoesItem}>
                    {a.linkProva && (
                      <a href={a.linkProva} target="_blank" rel="noopener noreferrer">
                        {t("verRegistro")}
                        <span aria-hidden="true"> ↗</span>
                      </a>
                    )}
                    {a.ancora && <a href={`#${a.ancora}`}>{t("verNaLinha")}</a>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
