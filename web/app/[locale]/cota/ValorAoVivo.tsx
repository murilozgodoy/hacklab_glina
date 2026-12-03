"use client";

// "Em outra moeda" (02/12): o valor da posição na moeda que a pessoa escolher, conferido o tempo
// todo enquanto a página está aberta.
// - Preço da cota e saldo: relidos no registro público a cada minuto (valorRede.ts). São os da
//   gestora e do contrato: os mesmos do resto do extrato.
// - Câmbio do dólar para a moeda escolhida: de fora (nucleo/src/cambio.ts: Banco Central Europeu
//   pelo Frankfurter, com a ExchangeRate-API de reserva), buscado de novo a cada 5 minutos. Não é
//   o câmbio da gestora nem é comprovado pela blockchain; a tela diz a fonte e a data.
// Falha nunca vira zero: sem resposta, a tela mostra o último valor que deu certo, ou diz que
// não conseguiu.
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { Endereco } from "@hacklab/nucleo";
import { MOEDAS, buscarCambio, valorNaMoeda6, type Cotacao, type Moeda } from "@hacklab/nucleo/cambio";
import { dataCurta, moeda6 } from "./formatar";
import type { ValorAgora } from "./valorAgora";
import s from "./cota.module.css";

const CHAVE_MOEDA = "glina-d5.moeda.v1";
const A_CADA_MS_REDE = 60_000;
const A_CADA_MS_CAMBIO = 5 * 60_000;

type Props = {
  idioma: string;
  moedaInicial: Moeda;
  carteira: Endereco;
  decimals: number;
  /** O que a cópia já diz (o extrato montado no servidor): a tela abre com isto. */
  copia: { snapshotId: number; versao: number; dataISO: string; precoCotaUSD6: string; cambioBRLporUSD6: string; saldo: string };
  /** Vazio: sem RPC configurado, o preço e o saldo ficam os da cópia. */
  rede: { rpcs: string[]; chainId: number; valorCota: Endereco; cotaToken: Endereco } | null;
};

type Situacao<T> = { tipo: "AGUARDANDO" } | { tipo: "OK"; valor: T; em: Date } | { tipo: "FALHOU"; ultimo: { valor: T; em: Date } | null };

function lerMoedaGuardada(): Moeda | null {
  try {
    const m = localStorage.getItem(CHAVE_MOEDA);
    return m && (MOEDAS as readonly string[]).includes(m) ? (m as Moeda) : null;
  } catch {
    return null;
  }
}

/** A taxa com até 4 casas (0,9212 euro por dólar): só para ler, nenhuma conta usa este texto. */
function taxaNaTela(taxa6: bigint, moeda: Moeda, idioma: string): string {
  return new Intl.NumberFormat(idioma, {
    style: "currency",
    currency: moeda,
    currencyDisplay: moeda === "BRL" ? "narrowSymbol" : "symbol",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(Number(taxa6) / 1_000_000);
}

export function ValorAoVivo({ idioma, moedaInicial, carteira, decimals, copia, rede }: Props) {
  const t = useTranslations("extrato.emOutraMoeda");
  const [moeda, setMoeda] = useState<Moeda>(moedaInicial);
  const [naRede, setNaRede] = useState<Situacao<ValorAgora>>({ tipo: "AGUARDANDO" });
  const [cambio, setCambio] = useState<Situacao<Cotacao>>({ tipo: "AGUARDANDO" });
  const [atualizando, setAtualizando] = useState(false);
  const moedaAtual = useRef(moeda);
  moedaAtual.current = moeda;

  useEffect(() => {
    const guardada = lerMoedaGuardada();
    if (guardada) setMoeda(guardada);
  }, []);

  const conferirRede = useCallback(async () => {
    if (!rede) return;
    const { lerValorNaRede } = await import("./valorRede");
    const r = await lerValorNaRede({ ...rede, carteira }).catch(() => null);
    setNaRede((antes) =>
      r ? { tipo: "OK", valor: r, em: new Date() } : { tipo: "FALHOU", ultimo: antes.tipo === "OK" ? antes : antes.tipo === "FALHOU" ? antes.ultimo : null },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carteira, rede?.rpcs.join(" ")]);

  const conferirCambio = useCallback(async (m: Moeda) => {
    const r = await buscarCambio(m, fetch).catch(() => null);
    if (moedaAtual.current !== m) return; // a pessoa já trocou de moeda
    setCambio((antes) =>
      r ? { tipo: "OK", valor: r, em: new Date() } : { tipo: "FALHOU", ultimo: antes.tipo === "OK" && antes.valor.moeda === m ? antes : null },
    );
  }, []);

  // Preço e saldo: agora e a cada minuto, só com a aba à vista.
  useEffect(() => {
    void conferirRede();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void conferirRede();
    }, A_CADA_MS_REDE);
    return () => clearInterval(id);
  }, [conferirRede]);

  // Câmbio: ao trocar de moeda e a cada 5 minutos.
  useEffect(() => {
    setCambio({ tipo: "AGUARDANDO" });
    void conferirCambio(moeda);
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void conferirCambio(moeda);
    }, A_CADA_MS_CAMBIO);
    return () => clearInterval(id);
  }, [moeda, conferirCambio]);

  async function atualizarAgora() {
    setAtualizando(true);
    await Promise.all([conferirRede(), conferirCambio(moeda)]);
    setAtualizando(false);
  }

  function escolher(m: Moeda) {
    setMoeda(m);
    try {
      localStorage.setItem(CHAVE_MOEDA, m);
    } catch {
      // sem armazenamento: vale só nesta visita
    }
  }

  // O que vale agora: a leitura da rede, se deu certo alguma vez; senão, a cópia.
  const daRede = naRede.tipo === "OK" ? naRede.valor : naRede.tipo === "FALHOU" ? (naRede.ultimo?.valor ?? null) : null;
  const preco = daRede ? daRede.precoCotaUSD6 : BigInt(copia.precoCotaUSD6);
  const saldo = daRede ? daRede.saldo : BigInt(copia.saldo);
  const dataPreco = daRede ? daRede.dataISO : copia.dataISO;
  const precoNovo = daRede !== null && (daRede.snapshotId !== copia.snapshotId || daRede.versao !== copia.versao);
  const saldoNovo = daRede !== null && daRede.saldo !== BigInt(copia.saldo);

  const cot = cambio.tipo === "OK" ? cambio.valor : cambio.tipo === "FALHOU" ? (cambio.ultimo?.valor ?? null) : null;
  const valor = cot ? valorNaMoeda6(saldo, decimals, preco, cot.taxa6).toString() : null;
  const hora = (d: Date) => d.toLocaleTimeString(idioma, { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  return (
    <section className={s.emOutraMoeda} aria-labelledby="titulo-outra-moeda" data-campo="valor-ao-vivo">
      <div className={s.emOutraMoedaTopo}>
        <h2 id="titulo-outra-moeda" className={s.rotulo}>
          {t("titulo")}
        </h2>
        <label className={s.escolhaMoeda}>
          <span className="so-leitor">{t("escolher")}</span>
          <select value={moeda} onChange={(e) => escolher(e.target.value as Moeda)} data-campo="moeda">
            {MOEDAS.map((m) => (
              <option key={m} value={m}>
                {m} · {t(`moedas.${m}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className={s.valor} aria-live="polite" data-campo="valor-moeda">
        {valor !== null ? `≈ ${moeda6(valor, moeda, idioma)}` : cambio.tipo === "AGUARDANDO" ? t("buscando") : t("semCambio")}
      </p>

      <p className={s.nota}>
        {t("conta", { preco: moeda6(preco.toString(), "USD", idioma), data: dataCurta(dataPreco, idioma) })}
        {cot && moeda !== "USD" && (
          <>
            {" "}
            {t("cambio", {
              taxa: taxaNaTela(cot.taxa6, moeda, idioma),
              data: cot.dataISO ? dataCurta(cot.dataISO, idioma) : "",
              fonte: t(`fontes.${cot.fonte}`),
            })}
          </>
        )}
      </p>
      {moeda !== "USD" && <p className={s.nota}>{t("naoEDaGestora")}</p>}
      {moeda === "BRL" && cot && (
        <p className={s.nota}>{t("brlDaGestora", { cambio: moeda6(daRede ? daRede.cambioBRLporUSD6.toString() : copia.cambioBRLporUSD6, "BRL", idioma) })}</p>
      )}
      {cot?.fonte === "EXCHANGERATE_API" && (
        <p className={s.nota}>
          <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer">
            Rates By Exchange Rate API
          </a>
        </p>
      )}

      {precoNovo && daRede && (
        <p className={`${s.nota} ${s.alerta}`} role="status">
          {t("precoNovo", { preco: moeda6(daRede.precoCotaUSD6.toString(), "USD", idioma), data: dataCurta(daRede.dataISO, idioma) })}
        </p>
      )}
      {saldoNovo && <p className={`${s.nota} ${s.alerta}`} role="status">{t("saldoNovo")}</p>}

      <p className={s.aoVivo} role="status" data-campo="conferido">
        {!rede
          ? t("semRede")
          : naRede.tipo === "AGUARDANDO"
            ? t("conferindo")
            : naRede.tipo === "OK"
              ? t("conferidoAs", { hora: hora(naRede.em) })
              : t("redeFalhou")}
        {cambio.tipo === "OK" && moeda !== "USD" && <> {t("cambioAs", { hora: hora(cambio.em) })}</>}
        {cambio.tipo === "FALHOU" && cot && <> {t("cambioAntigo")}</>}
      </p>
      <p className={s.acaoAviso}>
        <button type="button" className="botao botao-secundario" onClick={atualizarAgora} disabled={atualizando} data-campo="atualizar">
          {atualizando ? t("atualizando") : t("atualizar")}
        </button>
      </p>
    </section>
  );
}
