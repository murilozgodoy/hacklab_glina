"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useIsolamento } from "@/lib/isolamento";
import { obterMotor, threadsRecomendadas, type EtapaMotor, type OrigemCrs } from "@/lib/motor";
import { montarCenario } from "./cenario";
import estilos from "./diagnostico.module.css";

type Medida = {
  threads: number;
  carregarMs: number;
  gerarMs: number;
  verificarMs: number;
  bytes: number;
  valido: boolean;
  origemCrs: OrigemCrs;
};

const agora = () => performance.now();
const desde = (inicio: number) => Math.round(agora() - inicio);

export function Painel({ locale }: { locale: string }) {
  const t = useTranslations("diagnostico");
  const isolamento = useIsolamento();
  const [etapa, setEtapa] = useState<EtapaMotor | null>(null);
  const [medidas, setMedidas] = useState<Medida[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  const pronto = isolamento === "isolado" || isolamento === "sem-isolamento";
  const ocupado = etapa === "carregando" || etapa === "calculando";
  const nucleos = pronto ? navigator.hardwareConcurrency || 1 : null;

  async function medir(threads?: number) {
    setErro(null);
    try {
      let inicio = agora();
      const motor = await obterMotor({ threads, aoProgredir: setEtapa });
      const { entrada, nullifierEsperado } = await montarCenario();
      const carregarMs = desde(inicio);

      inicio = agora();
      const comprovante = await motor.gerarComprovante(entrada);
      const gerarMs = desde(inicio);

      inicio = agora();
      const aceito = await motor.verificarComprovante(comprovante);
      const verificarMs = desde(inicio);

      setMedidas((anteriores) => [
        ...anteriores,
        {
          threads: motor.threads,
          carregarMs,
          gerarMs,
          verificarMs,
          bytes: comprovante.prova.length,
          valido: aceito && comprovante.publicos.nullifier === nullifierEsperado,
          origemCrs: motor.origemCrs,
        },
      ]);
    } catch (falha) {
      setEtapa(null);
      setErro(falha instanceof Error ? falha.message : String(falha));
    }
  }

  return (
    <>
      <h1>{t("titulo")}</h1>
      <p>{t("explicacao")}</p>

      <dl className={estilos.fatos}>
        <dt>{t("isolamento")}</dt>
        <dd data-campo="isolado">
          {isolamento === "verificando" && t("verificando")}
          {isolamento === "recarregando" && t("recarregando")}
          {isolamento === "isolado" && t("sim")}
          {isolamento === "sem-isolamento" && t("nao")}
        </dd>
        <dt>{t("nucleos")}</dt>
        <dd data-campo="nucleos">{nucleos ?? t("verificando")}</dd>
        <dt>{t("threadsMotor")}</dt>
        <dd data-campo="threads">{pronto ? threadsRecomendadas() : t("verificando")}</dd>
      </dl>

      {isolamento === "sem-isolamento" && <p className={estilos.aviso}>{t("avisoSemIsolamento")}</p>}

      <p className={estilos.botoes}>
        <button type="button" disabled={!pronto || ocupado} onClick={() => medir()}>
          {t("gerar")}
        </button>
        <button type="button" disabled={!pronto || ocupado} onClick={() => medir(1)}>
          {t("gerarUmaThread")}
        </button>
      </p>

      {etapa && (
        <p role="status" data-campo="etapa" data-etapa={etapa}>
          {t(`etapa.${etapa}`)} {ocupado && <progress aria-label={t(`etapa.${etapa}`)} />}
        </p>
      )}
      {erro && (
        <p role="alert" className={estilos.aviso} data-campo="erro">
          {t("erro", { mensagem: erro })}
        </p>
      )}

      <h2>{t("medidas")}</h2>
      {medidas.length === 0 ? (
        <p>{t("nenhuma")}</p>
      ) : (
        <ol className={estilos.medidas}>
          {medidas.map((m, i) => (
            <li key={i} data-campo="medida">
              <dl className={estilos.fatos}>
                <dt>{t("coluna.threads")}</dt>
                <dd>{m.threads}</dd>
                <dt>{t("coluna.carregar")}</dt>
                <dd>{t("ms", { valor: m.carregarMs })}</dd>
                <dt>{t("coluna.gerar")}</dt>
                <dd>{t("ms", { valor: m.gerarMs })}</dd>
                <dt>{t("coluna.verificar")}</dt>
                <dd>{t("ms", { valor: m.verificarMs })}</dd>
                <dt>{t("coluna.tamanho")}</dt>
                <dd>{t("bytes", { valor: m.bytes })}</dd>
                <dt>{t("coluna.valido")}</dt>
                <dd>{m.valido ? t("sim") : t("nao")}</dd>
                <dt>{t("coluna.crs")}</dt>
                <dd>{t(`crs.${m.origemCrs}`)}</dd>
              </dl>
            </li>
          ))}
        </ol>
      )}

      {/* <a> comum: trocar de modo precisa carregar o documento de novo (seção 5.2). */}
      <p>
        {isolamento === "sem-isolamento" ? (
          <a href={`/${locale}/diagnostico`}>{t("abrirComIsolamento")}</a>
        ) : (
          <a href={`/${locale}/diagnostico?semIsolamento=1`}>{t("abrirSemIsolamento")}</a>
        )}
      </p>
    </>
  );
}
