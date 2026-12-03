import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { formatarCotas, paramsParaTela } from "@hacklab/nucleo";
import { NoRegistro } from "@/components/NoRegistro";
import type { Extrato } from "./extrato";
import { dataCurta, moeda6, paramsDaVariacao } from "./formatar";
import { Selo } from "./Selo";
import s from "./cota.module.css";

// Saldo (o que o contrato garante) e valor em reais (o que a gestora informa). Redesenho de 02/12:
// à vista só os dois números, cada um com a marca do seu selo; problemas (saldo que não bate,
// preço atrasado, bloqueio) continuam à vista. O resto (preço, câmbio, variação, links para o
// registro) fica num "Entenda estes números" só.
/**
 * `valorAoVivo` (02/12): quando existe, o topo do cartão é o seletor de moeda com o valor grande
 * (ValorAoVivo), e o saldo em cotas vai embaixo, menor. Recebe o bloco do saldo para pôr no lugar.
 */
export async function Resumo({
  extrato,
  idioma,
  valorAoVivo,
}: {
  extrato: Extrato;
  idioma: string;
  valorAoVivo?: ((saldo: ReactNode, entenda: ReactNode) => ReactNode) | null;
}) {
  const t = await getTranslations("extrato");
  const ts = await getTranslations("extrato.selo");
  const { saldo, valor, bloqueio, links } = extrato;
  const comValorAoVivo = Boolean(valorAoVivo) && valor.situacao === "PUBLICADO" && saldo.situacao === "LIDO";
  const blocoDoSaldo = (
    <div className={comValorAoVivo ? s.saldoEmbaixo : undefined} data-campo="saldo">
        {saldo.situacao === "LIDO" ? (
        <>
          <p className={s.numero}>{t("saldo.cotas", paramsParaTela({ quantidade: saldo.cotas }, idioma))}</p>
          <p className={s.marca}>
            <Selo selo={saldo.selo} discreto /> {ts(saldo.selo)}
          </p>
          {!saldo.confereHistorico && (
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
          <p className={s.nota}>{t("saldo.naoLidoTexto", paramsParaTela({ quantidade: saldo.reconstruidoCotas }, idioma))}</p>
        </>
      )}
    </div>
  );

  const conteudoDoEntenda = (
    <>
          {saldo.situacao === "LIDO" && (
            <p className={s.nota}>
              {t("saldo.confere")} <NoRegistro href={links.saldo} rotulo={t("links.saldo")} />
            </p>
          )}
          {valor.situacao === "PUBLICADO" && (
            <>
              <p className={s.nota}>
                {t("valor.texto", {
                  preco: moeda6(valor.precoCotaUSD6, "USD", idioma),
                  cambio: moeda6(valor.cambioBRLporUSD6, "BRL", idioma),
                  data: dataCurta(valor.dataISO, idioma),
                })}{" "}
                {t("valor.naoGarante")} <NoRegistro href={links.valor} rotulo={t("links.valor")} />
              </p>
              {valor.corrigido && (
                <p className={s.nota}>
                  {valor.motivoCorrecao ? t("valor.corrigidoComMotivo", { motivo: valor.motivoCorrecao }) : t("valor.corrigido")}
                </p>
              )}
              {valor.variacao && (
                <p className={s.nota} data-variacao={valor.variacao.chave}>
                  {t(`valor.variacao.${valor.variacao.chave}`, paramsDaVariacao(valor.variacao, valor.dataISO, idioma))}{" "}
                  {valor.variacao.comparadoComCorrecaoPosterior &&
                    `${t("valor.variacao.comValorCorrigido", paramsDaVariacao(valor.variacao, valor.dataISO, idioma))} `}
                  {t("valor.variacao.naoPromete")}
                </p>
              )}
            </>
          )}
    </>
  );

  return (
    <>
      <section className={s.resumo} aria-label={t("saldo.rotulo")}>
        {comValorAoVivo ? valorAoVivo!(blocoDoSaldo, conteudoDoEntenda) : blocoDoSaldo}

        {comValorAoVivo ? (
          valor.situacao === "PUBLICADO" &&
          valor.diasDeAtraso > 1 && <p className={`${s.nota} ${s.alerta}`}>{t("valor.atrasado", { dias: valor.diasDeAtraso })}</p>
        ) : valor.situacao === "PUBLICADO" ? (
          <>
            <p className={s.valor}>≈ {moeda6(valor.brl6, "BRL", idioma)}</p>
            <p className={s.marca}>
              <Selo selo={valor.selo} discreto /> {ts(valor.selo)} · {t("precoDe", { data: dataCurta(valor.dataISO, idioma) })}
            </p>
            {valor.diasDeAtraso > 1 && <p className={`${s.nota} ${s.alerta}`}>{t("valor.atrasado", { dias: valor.diasDeAtraso })}</p>}
          </>
        ) : (
          <p className={s.nota}>{valor.motivo === "SEM_SALDO" ? t("valor.semSaldo") : t("valor.ausente")}</p>
        )}

        {!comValorAoVivo && (
          <details className={s.entenda}>
            <summary>{t("entendaNumeros")}</summary>
            {conteudoDoEntenda}
          </details>
        )}
      </section>

      {bloqueio && (
        <div className={`caixa-aviso ${s.aviso}`} role="status">
          <h2>{t("bloqueada.titulo")}</h2>
          <p>{bloqueio.motivo ? t("bloqueada.comMotivo", { motivo: bloqueio.motivo }) : t("bloqueada.semMotivo")}</p>
          {links.bloqueio?.tipo === "BLOQUEIO" && <NoRegistro href={links.bloqueio.href} rotulo={t("links.bloqueio")} />}
        </div>
      )}
    </>
  );
}
