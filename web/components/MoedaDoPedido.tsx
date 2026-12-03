"use client";

// Peças da tela para o pedido em outra moeda (02/12): o seletor e a frase que mostra o equivalente
// em reais, que é o valor que o comprovante de fato confere.
import { useTranslations } from "next-intl";
import { MOEDAS, type Moeda } from "@hacklab/nucleo/cambio";
import type { MoedaDoPedido } from "@hacklab/nucleo/moeda-do-pedido";
import { formatarData, formatarReais, idiomaIntl } from "@/lib/formatos";
import { textoDoValorDoPedido } from "@/lib/moeda-do-pedido";
import estilos from "./comprovante.module.css";

/** Seletor de moeda. No investidor qualificado fica só o real: a regra da CVM é em reais. */
export function CampoMoeda({
  id,
  moeda,
  aoMudar,
  soReais,
}: {
  id: string;
  moeda: Moeda;
  aoMudar: (m: Moeda) => void;
  soReais: boolean;
}) {
  const t = useTranslations("extrato.emOutraMoeda");
  const tc = useTranslations("comprovante.moeda");
  return (
    <>
      <label htmlFor={id}>{tc("rotulo")}</label>
      <select id={id} value={soReais ? "BRL" : moeda} disabled={soReais} onChange={(e) => aoMudar(e.target.value as Moeda)} data-campo="moeda-do-pedido">
        {MOEDAS.map((m) => (
          <option key={m} value={m}>
            {m} · {t(`moedas.${m}`)}
          </option>
        ))}
      </select>
      {soReais && <p className={estilos.dica}>{tc("soReais")}</p>}
    </>
  );
}

/** "€ 10.000 equivalem a R$ 54.497,10 pelo câmbio da gestora…": só quando o pedido foi em outra moeda. */
export function EquivalenciaDaMoeda({ valorBRL6, moeda, locale }: { valorBRL6: bigint; moeda: MoedaDoPedido | null | undefined; locale: string }) {
  const tc = useTranslations("comprovante.moeda");
  const t = useTranslations("extrato.emOutraMoeda");
  if (!moeda) return null;
  const taxa = new Intl.NumberFormat(idiomaIntl(locale), {
    style: "currency",
    currency: moeda.moeda,
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(Number(moeda.taxa6) / 1_000_000);
  return (
    <p data-campo="equivalencia" className={estilos.suave}>
      {moeda.moeda === "USD"
        ? tc("equivaleDolar", { valor: textoDoValorDoPedido(valorBRL6, moeda, locale), reais: formatarReais(valorBRL6, locale) })
        : tc("equivale", {
            valor: textoDoValorDoPedido(valorBRL6, moeda, locale),
            reais: formatarReais(valorBRL6, locale),
            taxa,
            data: moeda.dataISO ? formatarData(moeda.dataISO, locale) : "",
            fonte: t(`fontes.${moeda.fonte}`),
          })}
    </p>
  );
}
