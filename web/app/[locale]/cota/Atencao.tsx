import { getTranslations } from "next-intl/server";
import { NoRegistro } from "@/components/NoRegistro";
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
