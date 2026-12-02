"use client";

// Página /auditar: "audite a foto do dia" e "tente fraudar". Dono: C (Murilo).
// Tudo roda neste aparelho. A auditoria usa a auditarFoto do núcleo (a mesma do comando auditar-raiz)
// e as tentativas usam nucleo/src/fraudes.ts: cada resultado vem da conferência de verdade.
// O comprovante de verdade é gerado com o segredo de demonstração de uma carteira de exemplo, que
// não sai do aparelho (nenhum pedido de rede leva carteira ou segredo).
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { Auditoria, Cenario, ResultadoDaTentativa, Tentativa } from "@hacklab/nucleo";
import estilos from "@/components/comprovante.module.css";
import { NoRegistro } from "@/components/NoRegistro";
import { ehSemDados, obterDados, type OrigemDosDados } from "@/lib/dados";
import { formatarData, formatarReais, formatarSegundos } from "@/lib/formatos";
import { useIsolamento } from "@/lib/isolamento";
import { obterMotor } from "@/lib/motor";
import { linksDaTela, txDaFotoPublica } from "../verificar/registro";
import s from "./auditar.module.css";
import { placarDasTentativas, textoDaTentativa, vistaDaTentativa } from "./vista";
import { Palco } from "@/components/Palco";

const ORDEM: readonly Tentativa[] = ["SEM_O_SEGREDO", "UMA_LETRA_TROCADA", "OUTRO_PEDIDO", "SALDO_TROCADO_NA_FOTO"];

type Base = { origem: OrigemDosDados; fotoId: number; dataISO: string; txDaFoto: string | undefined };
type EstadoDaAuditoria = { fase: "parado" | "rodando" | "erro" } | { fase: "feito"; resultado: Auditoria; ms: number };
type EstadoDoCenario = "parado" | "gerando" | "pronto" | "semCenario" | "erro";
type EstadoDaTentativa = "rodando" | ResultadoDaTentativa;

export function Auditor({ locale }: { locale: string }) {
  const t = useTranslations("auditar");
  const tc = useTranslations("comprovante");
  const tv = useTranslations("verificar");
  const isolamento = useIsolamento();
  const pronto = isolamento === "isolado" || isolamento === "sem-isolamento";

  const [base, setBase] = useState<Base | null>(null);
  const [carga, setCarga] = useState<"carregando" | "pronta" | "semDados" | "semFoto" | "erro">("carregando");
  const [auditoria, setAuditoria] = useState<EstadoDaAuditoria>({ fase: "parado" });
  const [estadoDoCenario, setEstadoDoCenario] = useState<EstadoDoCenario>("parado");
  const [tentativas, setTentativas] = useState<Partial<Record<Tentativa, EstadoDaTentativa>>>({});
  const cenario = useRef<Cenario | null>(null);
  const [valorDoCenario, setValorDoCenario] = useState<bigint | null>(null);

  useEffect(() => {
    if (!pronto) return;
    let vivo = true;
    (async () => {
      try {
        const dados = await obterDados();
        const fotoId = await dados.fotoAtual();
        if (!vivo) return;
        if (fotoId === null) return setCarga("semFoto");
        const nucleo = await import("@hacklab/nucleo");
        const json = await dados.foto(fotoId);
        const foto = nucleo.validarFoto(json);
        if (!vivo) return;
        setBase({ origem: dados.origem, fotoId, dataISO: foto.dataISO, txDaFoto: txDaFotoPublica(json) });
        setCarga("pronta");
      } catch (erro) {
        if (vivo) setCarga(ehSemDados(erro) ? "semDados" : "erro");
      }
    })();
    return () => {
      vivo = false;
    };
  }, [pronto]);

  // 1. Auditoria: baixa a lista de novo, refaz a raiz e compara com a que o contrato guarda.
  async function auditar() {
    if (!base || auditoria.fase === "rodando") return;
    setAuditoria({ fase: "rodando" });
    try {
      const inicio = performance.now();
      const dados = await obterDados();
      const nucleo = await import("@hacklab/nucleo");
      const [json, raizPublicada] = await Promise.all([dados.foto(base.fotoId), dados.fontes.raizPublicada(base.fotoId)]);
      const resultado = await nucleo.auditarFoto({ foto: json, raizPublicada, esperado: { snapshotId: base.fotoId } });
      setAuditoria({ fase: "feito", resultado, ms: performance.now() - inicio });
    } catch {
      setAuditoria({ fase: "erro" });
    }
  }

  // 2. O comprovante de verdade (o controle): sem ele confirmado, não há o que tentar fraudar.
  async function preparar() {
    if (!base || estadoDoCenario === "gerando") return;
    setEstadoDoCenario("gerando");
    setTentativas({});
    try {
      const dados = await obterDados();
      const nucleo = await import("@hacklab/nucleo");
      const motor = await obterMotor();
      const json = await dados.foto(base.fotoId);
      for (const exemplo of await dados.exemplos()) {
        const segredo = nucleo.hexParaCampo(exemplo.segredo);
        if (segredo === null) continue;
        const r = await nucleo.prepararCenario({ foto: json, segredo, fontes: dados.fontes, motor });
        if (r.ok) {
          cenario.current = r.cenario;
          setValorDoCenario(BigInt(r.cenario.pedido.valorBRL6));
          setEstadoDoCenario("pronto");
          return;
        }
      }
      setEstadoDoCenario("semCenario");
    } catch {
      setEstadoDoCenario("erro");
    }
  }

  async function tentar(qual: Tentativa) {
    const atual = cenario.current;
    if (!atual) return;
    setTentativas((antes) => ({ ...antes, [qual]: "rodando" }));
    try {
      const dados = await obterDados();
      const nucleo = await import("@hacklab/nucleo");
      const motor = await obterMotor();
      const com = { motor, fontes: dados.fontes };
      const resultado =
        qual === "SEM_O_SEGREDO"
          ? await nucleo.tentarSemOSegredo(atual, com)
          : qual === "UMA_LETRA_TROCADA"
            ? await nucleo.tentarTrocarUmaLetra(atual, com)
            : qual === "OUTRO_PEDIDO"
              ? await nucleo.tentarEmOutroPedido(atual, com)
              : await nucleo.tentarTrocarSaldoNaFoto(atual, com);
      setTentativas((antes) => ({ ...antes, [qual]: resultado }));
    } catch {
      // Nem chegou a rodar (dados, núcleo ou motor não carregaram): "não foi possível testar", nunca "barrada".
      const naoRodou: ResultadoDaTentativa = { tentativa: qual, situacao: "nao_testada", onde: null, codigo: null, motivo: "ERRO_INESPERADO" };
      setTentativas((antes) => ({ ...antes, [qual]: naoRodou }));
    }
  }

  async function tentarTodas() {
    for (const qual of ORDEM) await tentar(qual);
  }

  const links = base ? linksDaTela(base.origem, base.fotoId, base.txDaFoto) : null;
  const data = base ? formatarData(base.dataISO, locale) : "";
  const feitas = ORDEM.map((q) => tentativas[q]).filter((r): r is ResultadoDaTentativa => typeof r === "object");
  const placar = placarDasTentativas(feitas);
  const algumaRodando = ORDEM.some((q) => tentativas[q] === "rodando");

  return (
    <div className={estilos.bloco}>
      <Palco pose="alerta">
        <h1>{t("titulo")}</h1>
        <p>{t("explicacao")}</p>
      </Palco>
      <p className={estilos.suave} data-campo="independente">
        {t("independente")} {links && <NoRegistro href={links.codigo} rotulo={t("verContrato")} />}
      </p>
      {carga === "carregando" && (
        <p role="status" className="carregando">
          {t("carregando")}
        </p>
      )}
      {carga === "semDados" && (
        <p role="alert" className="caixa-aviso" data-campo="sem-dados">
          <span>{tc("semDados")}</span>
        </p>
      )}
      {carga === "semFoto" && (
        <p role="alert" className="caixa-aviso" data-campo="sem-foto">
          <span>{t("semFoto")}</span>
        </p>
      )}
      {carga === "erro" && (
        <p role="alert" className="caixa-aviso caixa-aviso-erro" data-campo="erro-ao-carregar">
          <span>{t("erroAoCarregar")}</span>
        </p>
      )}
      {base?.origem === "desenvolvimento" && (
        <p className="caixa-aviso">
          <span>{tc("dadosDeDesenvolvimento")}</span>
        </p>
      )}

      {base && (
        <>
          <section className={s.secao} aria-labelledby="auditar-foto">
            <h2 id="auditar-foto">{t("foto.titulo")}</h2>
            <p>{t("foto.texto")}</p>
            <div className={s.acoes}>
              <button type="button" className="botao botao-primario" onClick={auditar} disabled={auditoria.fase === "rodando"} data-acao="auditar">
                {auditoria.fase === "rodando" ? t("foto.rodando") : t("foto.botao", { data })}
              </button>
            </div>
            <div aria-live="polite">
              {auditoria.fase === "erro" && (
                <p className="caixa-aviso caixa-aviso-erro" data-campo="auditoria-erro">
                  <span>{t("foto.erro")}</span>
                </p>
              )}
              {auditoria.fase === "feito" && (
                <div data-campo="auditoria" data-igual={auditoria.resultado.raizBate ? "sim" : "nao"} data-linhas={auditoria.resultado.folhas}>
                  <p>{t("foto.linhas", { n: auditoria.resultado.folhas, foto: auditoria.resultado.snapshotId, data })}</p>
                  <dl className={s.raizes}>
                    <div>
                      <dt>{t("foto.calculada")}</dt>
                      <dd data-campo="raiz-calculada">{auditoria.resultado.raizCalculada}</dd>
                    </div>
                    <div>
                      <dt>{t("foto.publicada")}</dt>
                      <dd data-campo="raiz-publicada">{auditoria.resultado.raizPublicada ?? t("foto.semRaiz")}</dd>
                    </div>
                  </dl>
                  <p className={s.veredito} data-igual={auditoria.resultado.raizBate ? "sim" : "nao"}>
                    {auditoria.resultado.raizBate ? `✓ ${t("foto.iguais")}` : `✗ ${t("foto.diferentes")}`}
                  </p>
                  <p className={estilos.suave}>{t("foto.tempo", { tempo: formatarSegundos(auditoria.ms, locale) })}</p>
                  {links && (
                    <p className={s.links}>
                      <NoRegistro href={links.foto} rotulo={t("foto.noContrato")} />
                      <a href={links.arquivoDaFoto} target="_blank" rel="noopener noreferrer" data-link="arquivo">
                        {t("foto.arquivo")}
                      </a>
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>

          <section className={s.secao} aria-labelledby="auditar-fraude">
            <h2 id="auditar-fraude">{t("fraude.titulo")}</h2>
            <p>{t("fraude.texto")}</p>
            <div className={s.acoes}>
              <button type="button" className="botao botao-primario" onClick={preparar} disabled={estadoDoCenario === "gerando" || algumaRodando} data-acao="preparar">
                {estadoDoCenario === "gerando" ? t("fraude.preparando") : t("fraude.preparar")}
              </button>
              {estadoDoCenario === "pronto" && (
                <button type="button" className="botao" onClick={tentarTodas} disabled={algumaRodando} data-acao="tentar-todas">
                  {t("fraude.tentarTodas")}
                </button>
              )}
            </div>
            <div aria-live="polite">
              {estadoDoCenario === "pronto" && valorDoCenario !== null && (
                <p className={s.veredito} data-igual="sim" data-campo="honesto">
                  ✓ {t("fraude.honesto", { comparacao: tv("pelomenos"), valor: formatarReais(valorDoCenario, locale) })}
                </p>
              )}
              {estadoDoCenario === "semCenario" && (
                <p className="caixa-aviso" data-campo="sem-cenario">
                  <span>{t("fraude.semCenario")}</span>
                </p>
              )}
              {estadoDoCenario === "erro" && (
                <p className="caixa-aviso caixa-aviso-erro" data-campo="cenario-erro">
                  <span>{t("fraude.erroAoPreparar")}</span>
                </p>
              )}
            </div>
            <ol className={s.tentativas}>
              {ORDEM.map((qual) => {
                const estado = tentativas[qual];
                const resultado = typeof estado === "object" ? estado : null;
                const vista = resultado ? vistaDaTentativa(resultado) : null;
                const texto = vista ? textoDaTentativa(t, vista) : null;
                return (
                  <li key={qual} className={s.tentativa} data-tentativa={qual}>
                    <h3>{t(`tentativa.${qual}.titulo`)}</h3>
                    <p>{t(`tentativa.${qual}.faz`)}</p>
                    <button type="button" className="botao" onClick={() => tentar(qual)} disabled={estadoDoCenario !== "pronto" || algumaRodando} data-acao="tentar">
                      {estado === "rodando" ? t("fraude.tentando") : vista?.tentarDeNovo ? t("fraude.tentarDeNovo") : t("fraude.tentar")}
                    </button>
                    <div aria-live="polite">
                      {resultado && vista && texto && (
                        <div
                          className={s.resultado}
                          data-campo="resultado"
                          data-barrada={vista.dataBarrada}
                          data-onde={resultado.onde ?? ""}
                          data-motivo={resultado.motivo ?? ""}
                        >
                          <p>
                            <strong>{texto.titulo}</strong>
                            {texto.detalhe && <> {texto.detalhe}</>}
                          </p>
                          {qual === "SALDO_TROCADO_NA_FOTO" && resultado.raizCalculada && (
                            <dl className={s.raizes}>
                              <div>
                                <dt>{t("tentativa.SALDO_TROCADO_NA_FOTO.adulterada")}</dt>
                                <dd>{resultado.raizCalculada}</dd>
                              </div>
                              <div>
                                <dt>{t("foto.publicada")}</dt>
                                <dd>{resultado.raizPublicada ?? t("foto.semRaiz")}</dd>
                              </div>
                            </dl>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
            {feitas.length > 0 && (
              <p
                className={s.veredito}
                data-campo="placar"
                data-barradas={placar.barradas}
                data-feitas={placar.feitas}
                data-passaram={placar.passaram}
                data-nao-testadas={placar.naoTestadas}
              >
                {t("fraude.placar", placar)}
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
