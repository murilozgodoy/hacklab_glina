import { getTranslations } from "next-intl/server";
import { NoRegistro } from "@/components/NoRegistro";
import { linkDaCarteira, linkDoCodigo, linkDosEventos } from "./links";
import type { Papeis as PapeisDoContrato } from "./extrato";
import { encurtarEndereco } from "./formatar";
import s from "./cota.module.css";

const ORDEM = ["EMISSOR", "COMPLIANCE", "ADMIN"] as const;

// "Quem pode mexer nas cotas" (seção 3.2): o que cada papel pode fazer, escrito no contrato,
// e quais carteiras têm cada papel, quando a fonte de dados souber. Cada carteira leva à sua página
// no registro público; as mudanças de papéis estão nos eventos do contrato (o cache não guarda a
// transação de cada uma, então o atalho é a lista de eventos).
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
  const tl = await getTranslations("extrato.links");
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
                        <span key={c} className={s.papelCarteira}>
                          {i > 0 && ", "}
                          <span className={s.mono} title={c}>
                            {encurtarEndereco(c)}
                          </span>
                          <NoRegistro href={linkDaCarteira(explorador, c)} rotulo={tl("papel")} compacto />
                        </span>
                      ))}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
      {papeis ? (
        <NoRegistro href={linkDosEventos(explorador, contrato)} rotulo={tl("mudancasDePapel")} className={s.atalho} />
      ) : (
        <>
          <p className={s.nota}>{t("semDados")}</p>
          <NoRegistro href={linkDoCodigo(explorador, contrato)} rotulo={t("verContrato")} className={s.atalho} />
        </>
      )}
    </section>
  );
}
