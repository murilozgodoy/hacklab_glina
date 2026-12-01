import { getTranslations } from "next-intl/server";
import { formatarCotas, paramsParaTela } from "@hacklab/nucleo";
import { NoRegistro } from "@/components/NoRegistro";
import type { Extrato } from "./extrato";
import { dataCurta, moeda6, paramsDaVariacao } from "./formatar";
import { Selo } from "./Selo";
import s from "./cota.module.css";

// Saldo (o que o contrato garante) e valor em reais (o que a gestora informa), lado a lado
// mas com selos diferentes: é a diferença que a Maria precisa enxergar. É a primeira coisa da tela;
// o aviso de bloqueio vem logo depois. Cada número leva ao registro público (NoRegistro).
export async function Resumo({ extrato, idioma }: { extrato: Extrato; idioma: string }) {
  const t = await getTranslations("extrato");
  const { saldo, valor, bloqueio, links } = extrato;

  return (
    <>
      <section className={s.resumo} aria-label={t("saldo.rotulo")}>
        <div className={s.figura}>
          <h2 className={s.rotulo}>{t("saldo.rotulo")}</h2>
          {saldo.situacao === "LIDO" ? (
            <>
              <p className={s.numero}>{t("saldo.cotas", paramsParaTela({ quantidade: saldo.cotas }, idioma))}</p>
              <Selo selo={saldo.selo} />
              <NoRegistro href={links.saldo} rotulo={t("links.saldo")} className={s.atalho} />
              {/* Quando bate, a explicação fica recolhida; quando não bate, o aviso fica à vista. */}
              {saldo.confereHistorico ? (
                <details className={s.entenda}>
                  <summary>{t("entenda")}</summary>
                  <p className={s.nota}>{t("saldo.confere")}</p>
                </details>
              ) : (
                <p className={`${s.nota} ${s.alerta}`}>
                  {t("saldo.naoConfere", {
                    contrato: formatarCotas(saldo.cotas, idioma),
                    nContrato: Number(saldo.cotas),
                    historico: formatarCotas(saldo.reconstruidoCotas, idioma),
                    nHistorico: Number(saldo.reconstruidoCotas),
                  })}
                </p>
              )}
            </>
          ) : (
            <>
              <p className={`${s.numero} ${s.numeroPendente}`}>{t("saldo.naoLido")}</p>
              <Selo selo={saldo.selo} />
              <p className={s.nota}>
                {t("saldo.naoLidoTexto", paramsParaTela({ quantidade: saldo.reconstruidoCotas }, idioma))}
              </p>
            </>
          )}
        </div>

        <div className={s.figura}>
          <h2 className={s.rotulo}>{t("valor.rotulo")}</h2>
          {valor.situacao === "PUBLICADO" ? (
            <>
              <p className={s.numero}>{moeda6(valor.brl6, "BRL", idioma)}</p>
              <Selo selo={valor.selo} />
              {/* Preço atrasado é aviso: fica à vista. O resto (preço, câmbio, correção) abre no toque. */}
              <NoRegistro href={links.valor} rotulo={t("links.valor")} className={s.atalho} />
              {valor.variacao && (
                // Variação desde a foto anterior, só pelo preço e pelo câmbio da gestora (🟡).
                <p className={`${s.nota} ${s.variacao}`} data-variacao={valor.variacao.chave}>
                  <Selo selo={valor.variacao.selo} />{" "}
                  {t(`valor.variacao.${valor.variacao.chave}`, paramsDaVariacao(valor.variacao, valor.dataISO, idioma))}{" "}
                  {/* O resumo fala de agora; a linha do tempo, daquele dia. Se a foto anterior foi corrigida depois, avisa. */}
                  {valor.variacao.comparadoComCorrecaoPosterior && (
                    <>{t("valor.variacao.comValorCorrigido", paramsDaVariacao(valor.variacao, valor.dataISO, idioma))} </>
                  )}
                  {t("valor.variacao.naoPromete")}{" "}
                  <NoRegistro
                    href={links.valorAnterior}
                    rotulo={t("valor.variacao.linkAnterior", { dataAnterior: dataCurta(valor.variacao.dataISOAnterior, idioma) })}
                    compacto
                  />
                </p>
              )}
              {valor.diasDeAtraso > 1 && (
                <p className={`${s.nota} ${s.alerta}`}>{t("valor.atrasado", { dias: valor.diasDeAtraso })}</p>
              )}
              <details className={s.entenda}>
                <summary>{t("entenda")}</summary>
                <p className={s.nota}>
                  {t("valor.texto", {
                    preco: moeda6(valor.precoCotaUSD6, "USD", idioma),
                    cambio: moeda6(valor.cambioBRLporUSD6, "BRL", idioma),
                    data: dataCurta(valor.dataISO, idioma),
                  })}{" "}
                  {t("valor.naoGarante")}
                </p>
                {valor.corrigido && (
                  <p className={s.nota}>
                    {valor.motivoCorrecao
                      ? t("valor.corrigidoComMotivo", { motivo: valor.motivoCorrecao })
                      : t("valor.corrigido")}
                  </p>
                )}
              </details>
            </>
          ) : (
            <>
              <p className={`${s.numero} ${s.numeroPendente}`}>{t("valor.indisponivel")}</p>
              <Selo selo={valor.selo} />
              <p className={s.nota}>{valor.motivo === "SEM_SALDO" ? t("valor.semSaldo") : t("valor.ausente")}</p>
            </>
          )}
        </div>
      </section>

      {bloqueio && (
        <div className={`caixa-aviso ${s.aviso}`} role="status">
          <h2>{t("bloqueada.titulo")}</h2>
          <p>
            {bloqueio.motivo ? t("bloqueada.comMotivo", { motivo: bloqueio.motivo }) : t("bloqueada.semMotivo")}
          </p>
          <p className={s.acaoAviso}>
            <Selo selo="INFORMADO" />
          </p>
          {links.bloqueio?.tipo === "BLOQUEIO" && (
            <NoRegistro href={links.bloqueio.href} rotulo={t("links.bloqueio")} className={s.atalho} />
          )}
        </div>
      )}
    </>
  );
}
