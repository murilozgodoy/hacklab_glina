import { getTranslations } from "next-intl/server";
import { NoRegistro } from "@/components/NoRegistro";
import type { AnomaliaNaTela } from "./extrato";
import { paramsDaAnomalia } from "./formatar";
import s from "./cota.module.css";

// Pontos de atenção (02/12): uma linha só, logo abaixo do saldo, que abre a lista. Sem pontos, nada.
export async function Atencao({ anomalias, idioma }: { anomalias: AnomaliaNaTela[]; idioma: string }) {
  const t = await getTranslations("extrato.atencao");
  const te = await getTranslations("extrato");
  if (anomalias.length === 0) return null;
  return (
    <details className={s.atencaoBanner} id="titulo-atencao">
      <summary>{te("atencaoResumo", { n: anomalias.length })}</summary>
      <ul className={s.lista}>
        {anomalias.map((a) => (
          <li key={a.id} id={`atencao-${a.id}`} className={s.atencaoItem}>
            <p>{t(`tipo.${a.tipo}`, paramsDaAnomalia(a, idioma))}</p>
            <NoRegistro href={a.linkProva} rotulo={t("verRegistro")} />
          </li>
        ))}
      </ul>
    </details>
  );
}
