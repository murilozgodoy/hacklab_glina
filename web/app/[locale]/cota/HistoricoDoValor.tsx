import { getTranslations } from "next-intl/server";
import { formatarMoeda6 } from "@hacklab/nucleo";
import type { FotoDoValor, RegistroDoValor } from "./extrato";
import { dataCurta, dataHoraLonga } from "./formatar";
import { Selo } from "./Selo";
import s from "./cota.module.css";

// Histórico do valor da cota (nível difícil do D-5): o valor de cada foto publicado pela gestora,
// com todas as versões, da publicação às correções, e o link de cada uma. Tudo é informação da
// gestora (selo 🟡): o registro guarda o número, mas não confere se ele está certo.
export async function HistoricoDoValor({ fotos, idioma }: { fotos: FotoDoValor[]; idioma: string }) {
  const t = await getTranslations("extrato.historico");
  const te = await getTranslations("extrato");
  const vale = (r: RegistroDoValor) => ({
    preco: formatarMoeda6(r.precoCotaUSD6, "USD", idioma),
    cambio: formatarMoeda6(r.cambioBRLporUSD6, "BRL", idioma),
  });

  return (
    <section className={s.secao} aria-labelledby="titulo-historico-valor">
      <h2 id="titulo-historico-valor" className={s.secaoTitulo}>
        {t("titulo")}
      </h2>
      <p className={s.secaoIntro}>{t("intro")}</p>
      <p className={s.nota}>
        <Selo selo="INFORMADO" /> {t("naoComprova")}
      </p>
      <ol className={s.historicoValor}>
        {fotos.map((foto) => (
          <li key={foto.snapshotId} className={s.fotoValor}>
            <h3 className={s.fotoValorTitulo}>
              {t("foto", { data: dataCurta(foto.dataISO, idioma) })}
              <span className={s.fotoValorVersao}>{t("versao", { versao: foto.atual.versao })}</span>
              {foto.corrigido && <span className={s.fotoValorCorrigido}>{t("corrigido")}</span>}
            </h3>
            <p className={s.fotoValorAtual}>{t("vale", vale(foto.atual))}</p>
            {foto.corrigido && (
              <p className={s.nota}>{foto.atual.motivo ? t("motivo", { motivo: foto.atual.motivo }) : t("semMotivo")}</p>
            )}
            <ul className={s.registrosValor}>
              {foto.registros.map((r) => (
                <li key={`${r.versao}-${r.linkProva}-${r.dataHora}`}>
                  <span>
                    {t(r.tipo === "PUBLICADO" ? "publicacao" : "correcao", {
                      ...vale(r),
                      versao: r.versao,
                      dataHora: dataHoraLonga(r.dataHora, idioma),
                    })}
                  </span>
                  {!r.confirmada && <span className={s.pendente}>{te("linha.aguardando")}</span>}
                  {r.linkProva && (
                    <a href={r.linkProva} target="_blank" rel="noopener noreferrer">
                      {t("verRegistro")}
                      <span aria-hidden="true">&nbsp;↗</span>
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
