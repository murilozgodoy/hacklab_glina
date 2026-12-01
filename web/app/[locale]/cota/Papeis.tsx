import { getTranslations } from "next-intl/server";
import { Icone } from "@/components/Icone";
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
  const linkContrato = `${explorador}/address/${contrato}#code`;
  return (
    <section className="secao" aria-labelledby="titulo-papeis">
      <h2 id="titulo-papeis">{t("titulo")}</h2>
      <p>{t("intro")}</p>
      <ul className={s.papeis}>
        {ORDEM.map((papel) => (
          <li key={papel} className="cartao">
            <h3>{t(`${papel}.nome`)}</h3>
            <p>{t(`${papel}.texto`)}</p>
            {papeis && (
              <p className={s.nota}>
                {t("quem")}{" "}
                {papeis[papel].length === 0
                  ? t("ninguem")
                  : papeis[papel].map((c, i) => (
                      <span key={c}>
                        {i > 0 && ", "}
                        <a href={`${explorador}/address/${c}`} target="_blank" rel="noopener noreferrer">
                          <code>{encurtarEndereco(c)}</code>
                        </a>
                      </span>
                    ))}
              </p>
            )}
          </li>
        ))}
      </ul>
      {!papeis && (
        <p className={s.aviso}>
          <Icone nome="alerta" tamanho={20} />
          <span>
            {t("semDados")}{" "}
            <a href={linkContrato} target="_blank" rel="noopener noreferrer">
              {t("verContrato")}
              <span aria-hidden="true"> ↗</span>
            </a>
          </span>
        </p>
      )}
    </section>
  );
}
