import { getTranslations } from "next-intl/server";
import type { Papeis as PapeisDoContrato } from "./extrato";
import { encurtarEndereco } from "./formatar";
import s from "./cota.module.css";

const ORDEM = ["EMISSOR", "COMPLIANCE", "ADMIN"] as const;

// "Quem pode mexer nas cotas" (seção 3.2): o que cada papel pode fazer, escrito no contrato,
// e quais carteiras têm cada papel, quando a fonte de dados souber.
export async function Papeis({
  papeis,
  explorador,
  contrato,
}: {
  papeis: PapeisDoContrato | null;
  explorador: string;
  contrato: string;
}) {
  const t = await getTranslations("extrato.papeis");
  return (
    <section className={s.secao} aria-labelledby="titulo-papeis">
      <h2 id="titulo-papeis" className={s.secaoTitulo}>
        {t("titulo")}
      </h2>
      <p className={s.secaoIntro}>{t("intro")}</p>
      <div className={s.lista}>
        {ORDEM.map((papel) => (
          <div key={papel} className={s.papel}>
            <h3>{t(`${papel}.nome`)}</h3>
            <div>
              <p>{t(`${papel}.texto`)}</p>
              {papeis && (
                <p className={s.nota}>
                  {t("quem")}{" "}
                  {papeis[papel].length === 0
                    ? t("ninguem")
                    : papeis[papel].map((c, i) => (
                        <span key={c}>
                          {i > 0 && ", "}
                          {explorador ? (
                            <a href={`${explorador}/address/${c}`} target="_blank" rel="noopener noreferrer" className={s.mono}>
                              {encurtarEndereco(c)}
                            </a>
                          ) : (
                            <span className={s.mono}>{encurtarEndereco(c)}</span>
                          )}
                        </span>
                      ))}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
      {!papeis && (
        <p className={s.nota}>
          {t("semDados")}{" "}
          {explorador && (
            <a className={s.linkLeve} href={`${explorador}/address/${contrato}#code`} target="_blank" rel="noopener noreferrer">
              {t("verContrato")}
              <span aria-hidden="true">&nbsp;↗</span>
            </a>
          )}
        </p>
      )}
    </section>
  );
}
