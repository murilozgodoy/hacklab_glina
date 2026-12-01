"use client";

// Conferência ao vivo (ADR 0026): depois que a página abre com a cópia, o navegador pergunta à
// rede, em até dois RPCs, se o saldo e o bloqueio continuam iguais. Só importa o núcleo por
// subcaminhos leves (eventos, tradutor, abis): o motor do comprovante não vem junto.
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { Selo } from "@hacklab/nucleo";
import { NoRegistro } from "@/components/NoRegistro";
import { formatarCotas, paramsParaTela, unidadesParaCotas } from "@hacklab/nucleo/tradutor";
import type { Conferencia, FraseNova } from "./aoVivo";
import { dataHoraLonga, encurtarEndereco } from "./formatar";
import type { PedidoDeConferencia } from "./rede";
import s from "./cota.module.css";

function SeloCliente({ selo }: { selo: Selo }) {
  const t = useTranslations("extrato.selo");
  return (
    <span className="selo" data-selo={selo}>
      {t(selo)}
    </span>
  );
}

/** `linkDoSaldo`: o saldo de agora no registro público (a página do contrato filtrada pela carteira). */
export function ConferenciaAoVivo(p: PedidoDeConferencia & { idioma: string; linkDoSaldo: string | null }) {
  const t = useTranslations("extrato.aoVivo");
  const tl = useTranslations("extrato.links");
  const saldoAgora = <NoRegistro href={p.linkDoSaldo} rotulo={tl("saldoAgora")} compacto />;
  const raiz = useTranslations();
  const [r, setR] = useState<Conferencia<FraseNova[]> | null>(null);

  useEffect(() => {
    let vivo = true;
    // A parte de rede (viem) só é baixada agora, depois que o extrato já está na tela.
    import("./rede")
      .then(({ conferirNaRede }) => conferirNaRede(p))
      .catch((): Conferencia<FraseNova[]> => ({ tipo: "INDISPONIVEL" }))
      .then((resultado) => vivo && setR(resultado));
    return () => {
      vivo = false;
    };
    // Confere uma vez por carteira e por conjunto de RPCs; o resto das props vem junto com elas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.carteira, p.rpcs.join(" ")]);

  const cotas = (unidades: string) => formatarCotas(unidadesParaCotas(BigInt(unidades), p.decimals), p.idioma);

  if (r === null) {
    return (
      <p className={s.aoVivo} role="status">
        {t("conferindo")}
      </p>
    );
  }
  switch (r.tipo) {
    case "IGUAL":
      return (
        <p className={`${s.aoVivo} ${s.aoVivoOk}`} role="status">
          {t("igual", { fontes: r.fontes, de: r.de })} {saldoAgora}
        </p>
      );
    case "COPIA_SEM_SALDO":
      return (
        <div className={`caixa-aviso ${s.aviso}`} role="status">
          <p>
            {t("copiaSemSaldo", paramsParaTela({ quantidade: unidadesParaCotas(BigInt(r.saldo), p.decimals) }, p.idioma))}{" "}
            {saldoAgora}
          </p>
          <p>{t(r.bloqueada ? "bloqueadaAgora" : "liberadaAgora")}</p>
        </div>
      );
    case "INDISPONIVEL":
    case "REDE_ERRADA":
      return (
        <p className={`${s.aoVivo} ${s.alerta}`} role="status">
          {t(r.tipo === "INDISPONIVEL" ? "indisponivel" : "redeErrada")}
        </p>
      );
    case "FONTES_DISCORDAM":
      return (
        <p className={`${s.aoVivo} ${s.alerta}`} role="status">
          {r.saldos[0] === r.saldos[1]
            ? t("discordamBloqueio")
            : t("discordam", { a: cotas(r.saldos[0]), b: cotas(r.saldos[1]) })}
        </p>
      );
    case "MUDOU": {
      // O saldo de agora só leva o selo verde quando todas as mudanças estão em blocos confirmados.
      const confirmado = r.novidades.ok && r.novidades.valor.length > 0 && r.novidades.valor.every((f) => f.confirmada);
      return (
        <section className={`caixa-aviso ${s.aviso}`} aria-labelledby="titulo-ao-vivo" role="status">
          <h2 id="titulo-ao-vivo">{t("mudouTitulo")}</h2>
          <p>
            {t("saldoAgora", paramsParaTela({ quantidade: unidadesParaCotas(BigInt(r.saldo), p.decimals) }, p.idioma))}{" "}
            {saldoAgora}
          </p>
          <p>{t(r.bloqueada ? "bloqueadaAgora" : "liberadaAgora")}</p>
          <p className={s.acaoAviso}>
            {confirmado ? <SeloCliente selo="COMPROVADO" /> : <span className={s.pendente}>{t("aguardandoSaldo")}</span>}
          </p>
          <h3 className={s.rotulo}>{t("novasTitulo")}</h3>
          {!r.novidades.ok ? (
            <p>{t("semNovas")}</p>
          ) : r.novidades.valor.length === 0 ? (
            <p>{t("nenhumaNova")}</p>
          ) : (
            <ol className={s.movimentos}>
              {r.novidades.valor.map((f) => {
                const params = paramsParaTela(f.params, p.idioma);
                if (f.params["contraparte"]) params["contraparte"] = encurtarEndereco(f.params["contraparte"]);
                return (
                  <li key={f.eventoId} className={s.mov}>
                    {f.params["dataHora"] && <p className={s.movData}>{dataHoraLonga(f.params["dataHora"], p.idioma)}</p>}
                    <p className={s.movTexto}>{raiz(f.chave, params)}</p>
                    <div className={s.movPe}>
                      <SeloCliente selo={f.selo} />
                      {!f.confirmada && <span className={s.pendente}>{raiz("extrato.linha.aguardando")}</span>}
                      <NoRegistro href={f.linkProva} rotulo={raiz("extrato.linha.verRegistro")} />
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      );
    }
  }
}
