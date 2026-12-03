"use client";

// O valor do patrimônio, na moeda que a pessoa escolher, no topo do extrato (02/12, pedido do
// Nader): o seletor em cima, o valor grande logo abaixo e as cotas embaixo (vêm como `children`).
// - Em reais: o câmbio da gestora, gravado no contrato. É o mesmo que o comprovante usa, e não
//   depende de serviço de fora. Assim só existe UM valor em reais na tela.
// - Em outra moeda: o preço da cota em dólar (da gestora) e o câmbio de mercado, de fora
//   (nucleo/src/cambio.ts: Banco Central Europeu pelo Frankfurter, ExchangeRate-API de reserva).
//   Não é o câmbio da gestora nem é comprovado pela blockchain; a tela diz a fonte e a data.
// Preço e saldo são relidos no registro público a cada minuto (valorRede.ts); o câmbio de fora,
// a cada 5 minutos. Falha nunca vira zero: fica o último valor que deu certo, ou a tela diz que
// não conseguiu.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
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
  /** O saldo em cotas, embaixo do valor. */
  children?: ReactNode;
  /** O "Entenda estes números" do saldo e do preço (Resumo): vai no mesmo lugar, um só recolhido. */
  entenda?: ReactNode;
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

/** "R$", "US$", "€": o símbolo da moeda no idioma da tela, para a lista. */
function simboloNo(idioma: string) {
  return (m: Moeda) =>
    new Intl.NumberFormat(idioma, { style: "currency", currency: m, currencyDisplay: m === "BRL" ? "narrowSymbol" : "symbol" })
      .formatToParts(0)
      .find((p) => p.type === "currency")?.value ?? m;
}

export function ValorAoVivo({ idioma, moedaInicial, carteira, decimals, copia, rede, children, entenda }: Props) {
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
    // Em reais vale o câmbio da gestora, que vem com o preço: nada a buscar fora.
    if (m === "BRL") return setCambio({ tipo: "AGUARDANDO" });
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

  const cambioGestora = daRede ? daRede.cambioBRLporUSD6 : BigInt(copia.cambioBRLporUSD6);
  const daGestora = moeda === "BRL";
  const deFora = cambio.tipo === "OK" ? cambio.valor : cambio.tipo === "FALHOU" ? (cambio.ultimo?.valor ?? null) : null;
  const cot: Cotacao | null = daGestora ? { moeda: "BRL", taxa6: cambioGestora, dataISO: dataPreco, fonte: "IDENTIDADE" } : deFora;
  const valor = cot ? valorNaMoeda6(saldo, decimals, preco, cot.taxa6).toString() : null;
  // A hora da última conferência que deu certo (rede ou câmbio), para o "Atualizado às".
  const emRede = naRede.tipo === "OK" ? naRede.em : null;
  const emCambio = !daGestora && cambio.tipo === "OK" ? cambio.em : null;
  const ultimaConferencia = emRede && emCambio ? (emRede > emCambio ? emRede : emCambio) : (emRede ?? emCambio);
  const horaCurta = (d: Date) => d.toLocaleTimeString(idioma, { hour: "2-digit", minute: "2-digit" });
  // "01/12" (ou "12/01" em inglês): o ano é o de hoje, e a data inteira fica em "De onde vêm".
  const diaMes = (iso: string) =>
    new Intl.DateTimeFormat(idioma, { day: "2-digit", month: "2-digit", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
  const simbolo = simboloNo(idioma);
  const hora = (d: Date) => d.toLocaleTimeString(idioma, { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  return (
    <section className={s.cartaoValor} aria-labelledby="titulo-valor" data-campo="valor-ao-vivo">
      <div className={s.topoValor}>
        <h2 id="titulo-valor" className={s.rotuloValor}>
          {t("titulo")}
        </h2>
        <label className={s.seletorMoeda}>
          <span className="so-leitor">{t("escolher")}</span>
          <select value={moeda} onChange={(e) => escolher(e.target.value as Moeda)} data-campo="moeda">
            {MOEDAS.map((m) => (
              <option key={m} value={m}>
                {simbolo(m)}  {t(`moedas.${m}`)}
              </option>
            ))}
          </select>
          <svg className={s.setaMoeda} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </label>
      </div>

      <p className={s.valorGrande} aria-live="polite" data-campo="valor-moeda">
        {valor !== null ? `≈ ${moeda6(valor, moeda, idioma)}` : cambio.tipo === "AGUARDANDO" ? t("buscando") : t("semCambio")}
      </p>
      <p className={s.origemValor}>
        <span className="selo selo-discreto" data-selo="INFORMADO" aria-hidden="true" />
        {daGestora ? t("origem.gestora") : t("origem.mercado")}
      </p>

      {/* À vista, só o essencial (pedido do Nader, 02/12): uma ficha curta, um dado por linha. */}
      <dl className={s.fichaMoeda} data-campo="resumo-moeda">
        <div>
          <dt>{t("ficha.preco")}</dt>
          <dd>
            {moeda6(preco.toString(), "USD", idioma)} <span>· {diaMes(dataPreco)}</span>
          </dd>
        </div>
        {cot && moeda !== "USD" && (
          <div>
            <dt>{daGestora ? t("ficha.cambioGestora") : t("ficha.cambio")}</dt>
            <dd>
              {t("ficha.umDolar", { taxa: taxaNaTela(cot.taxa6, moeda, idioma) })}
              {cot.dataISO && <span> · {diaMes(cot.dataISO)}</span>}
            </dd>
          </div>
        )}
        {ultimaConferencia && (
          <div>
            <dt>{t("ficha.atualizado")}</dt>
            <dd>{horaCurta(ultimaConferencia)}</dd>
          </div>
        )}
      </dl>

      {children}

      {/* Avisos continuam à vista: mudaram coisas ou algo falhou. */}
      {precoNovo && daRede && (
        <p className={`${s.nota} ${s.alerta}`} role="status">
          {t("precoNovo", { preco: moeda6(daRede.precoCotaUSD6.toString(), "USD", idioma), data: dataCurta(daRede.dataISO, idioma) })}
        </p>
      )}
      {saldoNovo && <p className={`${s.nota} ${s.alerta}`} role="status">{t("saldoNovo")}</p>}
      {rede && naRede.tipo === "FALHOU" && <p className={`${s.nota} ${s.alerta}`} role="status">{t("redeFalhou")}</p>}
      {!daGestora && cambio.tipo === "FALHOU" && cot && <p className={`${s.nota} ${s.alerta}`} role="status">{t("cambioAntigo")}</p>}

      <details className={s.entenda} data-campo="de-onde-vem">
        <summary>{t("verMais")}</summary>
        {entenda}
        <p className={s.nota}>
          {t("conta", { preco: moeda6(preco.toString(), "USD", idioma), data: dataCurta(dataPreco, idioma) })}
          {cot && moeda !== "USD" && !daGestora && (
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
        {daGestora ? (
          <p className={s.nota}>{t("brlDaGestora", { cambio: moeda6(cambioGestora.toString(), "BRL", idioma) })}</p>
        ) : (
          moeda !== "USD" && <p className={s.nota}>{t("naoEDaGestora")}</p>
        )}
        <p className={s.nota} data-campo="conferido">
          {!rede
            ? t("semRede")
            : naRede.tipo === "AGUARDANDO"
              ? t("conferindo")
              : naRede.tipo === "OK"
                ? t("conferidoAs", { hora: hora(naRede.em) })
                : t("redeFalhou")}
          {cambio.tipo === "OK" && !daGestora && moeda !== "USD" && <> {t("cambioAs", { hora: hora(cambio.em) })}</>}
        </p>
        <p>
          <button type="button" className="botao botao-secundario" onClick={atualizarAgora} disabled={atualizando} data-campo="atualizar">
            {atualizando ? t("atualizando") : t("atualizar")}
          </button>
        </p>
      </details>
      {/* Crédito que os termos da ExchangeRate-API pedem: à vista sempre que ela foi a fonte. */}
      {cot?.fonte === "EXCHANGERATE_API" && (
        <p className={s.nota}>
          <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer">
            Rates By Exchange Rate API
          </a>
        </p>
      )}
    </section>
  );
}
