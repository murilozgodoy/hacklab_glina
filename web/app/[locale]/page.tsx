import { getTranslations, setRequestLocale } from "next-intl/server";
import { exemplosDoCiclo, PASSOS } from "./_explicador/ciclo";
import { carregarDados, escolherFonte } from "./cota/dados";
import { hojeEmBrasilia } from "./cota/formatar";
import { NoRegistro } from "@/components/NoRegistro";
import { Palco } from "@/components/Palco";
import { BotaoAssistente } from "./_explicador/BotaoAssistente";
import s from "./_explicador/explicador.module.css";

// Página inicial (v3, 02/12): um menu de app. Cada coisa que a pessoa pode fazer é uma linha,
// e a demonstração guiada é um caminho à parte, para quem quer ver o ciclo inteiro.
// Links <a> comuns: /provar e /verificar precisam de carregamento completo (ADR 0011).

export default async function Inicio({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("explicador");

  const fonte = escolherFonte({ NODE_ENV: process.env.NODE_ENV, NEXT_PUBLIC_DADOS_DEV: process.env.NEXT_PUBLIC_DADOS_DEV });
  const carga = await carregarDados(fonte);
  // Cada passo abre uma consulta de verdade, de preferência numa conta de exemplo com nome (a Maria primeiro).
  const exemplos = exemplosDoCiclo(carga.ok ? carga.dados : null, hojeEmBrasilia(), carga.ok ? carga.exemplos.map((e) => e.carteira) : []);
  const primeiroExemplo = carga.ok ? carga.exemplos[0]?.carteira : undefined;
  // "Ver o extrato" abre a escolha de conta (as contas de exemplo e o campo de endereço): fica claro
  // que a página lê qualquer carteira e que a Maria é só uma delas. A demonstração guiada segue na Maria.
  const hrefExtrato = `/${locale}/cota`;
  const hrefDemo = primeiroExemplo ? `/${locale}/cota?carteira=${primeiroExemplo}&demo=1` : `/${locale}/cota?demo=1`;
  // De onde vêm os dados: o contrato do fundo no registro público (só com os dados da rede).
  const explorador = carga.ok ? carga.dados.cache.rede.explorador.replace(/[/]+$/, "") : "";
  const linkDoContrato = carga.ok && explorador ? `${explorador}/address/${carga.dados.cache.contratos.cotaToken}` : null;
  const acoes = [
    { chave: "extrato", href: hrefExtrato, icone: "≡" },
    { chave: "gerar", href: `/${locale}/provar`, icone: "✓" },
    { chave: "conferir", href: `/${locale}/verificar`, icone: "⌕" },
    { chave: "pedir", href: `/${locale}/pedir`, icone: "↗" },
  ] as const;

  return (
    <main id="conteudo" className={s.inicio}>
      <Palco pose="ola" grande>
        <h1 id="titulo">{t("home.titulo")}</h1>
        <p>{t("home.subtitulo")}</p>
      </Palco>

      <nav className={s.menu} aria-labelledby="titulo">
        {acoes.map((a, i) => (
          <a key={a.chave} className={s.acao} href={a.href} data-primeira={i === 0 ? "" : undefined} data-link={a.chave}>
            <span className={s.acaoIcone} aria-hidden="true">
              {a.icone}
            </span>
            <span className={s.acaoTexto}>
              <strong>{t(`home.acoes.${a.chave}.t`)}</strong>
              <span>{t(`home.acoes.${a.chave}.d`)}</span>
            </span>
            <span className={s.acaoSeta} aria-hidden="true">
              ›
            </span>
          </a>
        ))}
      </nav>

      <a className={s.demoCartao} href={hrefDemo} data-link="demo">
        <span className={s.demoPlay} aria-hidden="true">
          ▶
        </span>
        <span className={s.acaoTexto}>
          <strong>{t("home.demo.t")}</strong>
          <span>{t("home.demo.d")}</span>
        </span>
      </a>

      {/* Nada aqui é digitado à mão: dizer isso, com o contrato a um toque. */}
      {linkDoContrato && (
        <p className={s.real} data-campo="dados-reais">
          {t("home.real")} <NoRegistro href={linkDoContrato} rotulo={t("home.realLink")} />
        </p>
      )}

      <section className={s.indice} aria-labelledby="titulo-ciclo">
        <h2 id="titulo-ciclo">{t("home.cicloCurto")}</h2>
        <ol>
          {PASSOS.map((passo, i) => {
            const exemplo = exemplos[passo];
            const titulo = t(`ciclo.passo.${passo}.titulo`);
            return (
              <li key={passo}>
                <span className={s.indiceNumero} aria-hidden="true">
                  {i + 1}
                </span>
                {exemplo?.frase ? (
                  <a href={`/${locale}/cota?carteira=${exemplo.carteira}&passo=${passo}`}>{titulo}</a>
                ) : (
                  <span>{titulo}</span>
                )}
              </li>
            );
          })}
        </ol>
        <p className={s.indiceMais}>
          <a href={`/${locale}/entenda`}>{t("entender")}</a>
          {" · "}
          {/* /auditar é uma página isolada: <a> comum (ADR 0011). */}
          <a href={`/${locale}/auditar`} data-link="auditar">
            {t("auditarCurto")}
          </a>
        </p>

      </section>

      {/* Opcional: leva à página que explica como ligar o extrato ao assistente de IA da pessoa. */}
      <BotaoAssistente
        href={`/${locale}/assistente`}
        titulo={t("assistente.botao")}
        sigla={t("assistente.mcp")}
        detalhe={t("assistente.detalhe")}
      />
    </main>
  );
}
