import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Icone } from "@/components/Icone";
import { Atencao } from "./Atencao";
import { Busca } from "./Busca";
import { carregarDados, fonteSimulada, type Carga } from "./dados";
import { consultarCarteira, type Extrato } from "./extrato";
import { dataHoraEmBrasilia, encurtarEndereco, hojeEmBrasilia, idiomaIntl } from "./formatar";
import { LinhaDoTempo } from "./LinhaDoTempo";
import { Papeis } from "./Papeis";
import { Resumo } from "./Resumo";
import s from "./cota.module.css";

// Extrato da cota (seção 3.1): o produto principal do desafio D-5.
// A página é montada no servidor: o celular recebe tudo pronto, sem depender de JavaScript.

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "extrato" });
  return { title: t("titulo") };
}

function texto(v: string | string[] | undefined): string {
  return typeof v === "string" ? v : "";
}

export default async function Cota({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const busca = await searchParams;
  const t = await getTranslations("extrato");
  const idioma = idiomaIntl(locale);

  const digitado = texto(busca["carteira"]);
  // Só em desenvolvimento: ?simular=fonte-fora ou ?simular=rede-errada.
  const simular = process.env.NODE_ENV === "development" ? texto(busca["simular"]) || null : null;
  const fonte = fonteSimulada(simular);
  const carga = await carregarDados(fonte);
  const deNovo = `/${locale}/cota${digitado ? `?carteira=${encodeURIComponent(digitado)}` : ""}`;

  return (
    <main id="conteudo">
      <h1>{t("titulo")}</h1>
      <p className="chamada">{t("intro")}</p>

      <Busca locale={locale} digitado={digitado} exemplos={fonte.exemplos} />

      {carga.ok ? (
        <Resultado locale={locale} idioma={idioma} digitado={digitado} carga={carga} />
      ) : (
        <Erro titulo={t(`erro.${carga.erro}.titulo`)} texto={t(`erro.${carga.erro}.texto`)}>
          <a className="botao botao-secundario" href={deNovo}>
            {t("erro.tentarDeNovo")}
          </a>
        </Erro>
      )}

      <Limites />
    </main>
  );
}

function Erro({ titulo, texto, children }: { titulo: string; texto: string; children?: ReactNode }) {
  return (
    <div className={`cartao ${s.erro}`} role="alert">
      <Icone nome="alerta" />
      <div>
        <h2 className={s.alertaTitulo}>{titulo}</h2>
        <p>{texto}</p>
        {children}
      </div>
    </div>
  );
}

async function Resultado({
  locale,
  idioma,
  digitado,
  carga,
}: {
  locale: string;
  idioma: string;
  digitado: string;
  carga: Extract<Carga, { ok: true }>;
}) {
  const t = await getTranslations("extrato");
  const { dados } = carga;
  const { cache } = dados;
  const explorador = cache.rede.explorador.replace(/\/+$/, "");
  const consulta = consultarCarteira(dados, digitado, hojeEmBrasilia());
  const quando = dataHoraEmBrasilia(dados.origem.tipo === "COPIA" ? dados.origem.geradoEm : dados.origem.lidoEm, idioma);

  switch (consulta.tipo) {
    case "VAZIO":
      return null;
    case "ENDERECO_INVALIDO":
    case "ENDERECO_COM_ERRO_DE_DIGITACAO":
      return <Erro titulo={t(`erro.${consulta.tipo}.titulo`)} texto={t(`erro.${consulta.tipo}.texto`)} />;
    case "SEM_EVENTOS":
      return (
        <section className={`cartao ${s.vazio}`} role="status" aria-labelledby="titulo-vazio">
          <h2 id="titulo-vazio">{t("semEventos.titulo")}</h2>
          <p>{t("semEventos.texto", { carteira: encurtarEndereco(consulta.carteira), dataHora: quando })}</p>
          <p className={s.nota}>{t("semEventos.naoEErro")}</p>
          <a href={`${explorador}/address/${consulta.carteira}`} target="_blank" rel="noopener noreferrer">
            {t("semEventos.link")}
            <span aria-hidden="true"> ↗</span>
          </a>
        </section>
      );
    case "EXTRATO":
      return (
        <ExtratoNaTela
          extrato={consulta.extrato}
          locale={locale}
          idioma={idioma}
          explorador={explorador}
          origem={
            dados.origem.tipo === "COPIA"
              ? t("origem.copia", { dataHora: quando })
              : t("origem.aoVivo", { dataHora: quando })
          }
          explicaOrigem={dados.origem.tipo === "COPIA" ? t("origem.explicaCopia") : null}
          papeis={<Papeis papeis={dados.papeis} explorador={explorador} contrato={cache.contratos.cotaToken} />}
        />
      );
  }
}

async function ExtratoNaTela({
  extrato,
  locale,
  idioma,
  explorador,
  origem,
  explicaOrigem,
  papeis,
}: {
  extrato: Extrato;
  locale: string;
  idioma: string;
  explorador: string;
  origem: string;
  explicaOrigem: string | null;
  papeis: ReactNode;
}) {
  const t = await getTranslations("extrato");
  return (
    <div className={s.extrato}>
      <div className={s.cabecalhoExtrato}>
        <p className={s.carteira}>
          <span className={s.rotulo}>{t("carteira.rotulo")}</span>{" "}
          <code title={extrato.carteira}>{encurtarEndereco(extrato.carteira)}</code>{" "}
          <a href={`${explorador}/address/${extrato.carteira}`} target="_blank" rel="noopener noreferrer">
            {t("carteira.link")}
            <span aria-hidden="true"> ↗</span>
          </a>
        </p>
        <p className={s.origem}>
          <Icone nome="relogio" tamanho={18} />
          {origem}
        </p>
        {explicaOrigem && <p className={s.nota}>{explicaOrigem}</p>}
      </div>

      <Resumo extrato={extrato} idioma={idioma} />
      <LinhaDoTempo frases={extrato.frases} idioma={idioma} />
      <Atencao anomalias={extrato.anomalias} idioma={idioma} />
      {papeis}

      <section className={`secao cartao ${s.comprovar}`} aria-labelledby="titulo-comprovar">
        <h2 id="titulo-comprovar">{t("comprovar.titulo")}</h2>
        {extrato.podeComprovar ? (
          <>
            <p>{t("comprovar.texto")}</p>
            {/* <a> comum, nunca next/link nem router.push: /provar precisa de carregamento completo (ADR 0011). */}
            <a className="botao botao-primario" href={`/${locale}/provar?carteira=${extrato.carteira}`}>
              <Icone nome="escudo" />
              {t("comprovar.botao")}
            </a>
          </>
        ) : (
          <p className={s.nota}>
            {extrato.saldo.confereHistorico ? t("comprovar.semSaldo") : t("comprovar.naoConfere")}
          </p>
        )}
      </section>
    </div>
  );
}

async function Limites() {
  const t = await getTranslations("extrato");
  return (
    <>
      <section className="secao" aria-labelledby="titulo-limites">
        <h2 id="titulo-limites">{t("limites.titulo")}</h2>
        <div className="prova-grade">
          <div className="cartao prova-sim">
            <h3>
              <Icone nome="certo" />
              {t("limites.sim.titulo")}
            </h3>
            <ul>
              {["1", "2", "3"].map((i) => (
                <li key={i}>{t(`limites.sim.${i}`)}</li>
              ))}
            </ul>
          </div>
          <div className="cartao prova-nao">
            <h3>
              <Icone nome="nao" />
              {t("limites.nao.titulo")}
            </h3>
            <ul>
              {["1", "2", "3", "4"].map((i) => (
                <li key={i}>{t(`limites.nao.${i}`)}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <details className={`secao ${s.glossario}`}>
        <summary>{t("glossario.titulo")}</summary>
        <ul>
          {["cota", "registro", "carteira", "regulamento"].map((k) => (
            <li key={k}>{t(`glossario.${k}`)}</li>
          ))}
        </ul>
      </details>
    </>
  );
}
