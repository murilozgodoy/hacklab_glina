import { getTranslations } from "next-intl/server";
import { formatarCotas, paramsParaTela } from "@hacklab/nucleo";
import { Icone } from "@/components/Icone";
import type { Extrato } from "./extrato";
import { dataCurta, moeda6 } from "./formatar";
import { Selo } from "./Selo";
import s from "./cota.module.css";

// Saldo (o que o contrato garante) e valor em reais (o que a gestora informa), lado a lado
// mas com selos diferentes: é a diferença que a Maria precisa enxergar.
export async function Resumo({ extrato, idioma }: { extrato: Extrato; idioma: string }) {
  const t = await getTranslations("extrato");
  const { saldo, valor, bloqueio } = extrato;

  return (
    <>
      {bloqueio && (
        <div className={`cartao ${s.alerta}`} role="status">
          <Icone nome="bloqueio" />
          <div>
            <h2 className={s.alertaTitulo}>{t("bloqueada.titulo")}</h2>
            <p>
              {bloqueio.motivo
                ? t("bloqueada.comMotivo", { motivo: bloqueio.motivo })
                : t("bloqueada.semMotivo")}
            </p>
            <Selo selo="INFORMADO" />
          </div>
        </div>
      )}

      <section className={`cartao ${s.resumo}`} aria-labelledby="titulo-saldo">
        <div className={s.bloco}>
          <p id="titulo-saldo" className={s.rotulo}>
            {t("saldo.rotulo")}
          </p>
          <p className={s.saldo}>{t("saldo.cotas", paramsParaTela({ quantidade: saldo.cotas }, idioma))}</p>
          <Selo selo={saldo.selo} />
          <p className={s.nota}>
            {saldo.confereHistorico
              ? t("saldo.confere")
              : t("saldo.naoConfere", {
                  contrato: formatarCotas(saldo.cotas, idioma),
                  nContrato: Number(saldo.cotas),
                  historico: formatarCotas(saldo.reconstruidoCotas, idioma),
                  nHistorico: Number(saldo.reconstruidoCotas),
                })}
          </p>
        </div>

        <div className={s.bloco}>
          <p className={s.rotulo}>{t("valor.rotulo")}</p>
          {valor.situacao === "PUBLICADO" ? (
            <>
              <p className={s.valor}>{moeda6(valor.brl6, "BRL", idioma)}</p>
              <Selo selo={valor.selo} />
              <p className={s.nota}>
                {t("valor.texto", {
                  preco: moeda6(valor.precoCotaUSD6, "USD", idioma),
                  cambio: moeda6(valor.cambioBRLporUSD6, "BRL", idioma),
                  data: dataCurta(valor.dataISO, idioma),
                })}
              </p>
              {valor.diasDeAtraso > 1 && (
                <p className={s.aviso}>
                  <Icone nome="alerta" tamanho={20} />
                  {t("valor.atrasado", { dias: valor.diasDeAtraso })}
                </p>
              )}
              {valor.corrigido && (
                <p className={s.aviso}>
                  <Icone nome="informado" tamanho={20} />
                  {t("valor.corrigido")}
                </p>
              )}
              <p className={s.nota}>{t("valor.naoGarante")}</p>
            </>
          ) : (
            <>
              <Selo selo={valor.selo} />
              <p className={s.nota}>{t("valor.ausente")}</p>
            </>
          )}
        </div>
      </section>
    </>
  );
}
