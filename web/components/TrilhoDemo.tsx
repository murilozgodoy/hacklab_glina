"use client";

// Modo demonstração: um trilho fixo no topo que guia o ciclo inteiro (extrato → pedido →
// comprovante → conferência) e diz, em cada passo, qual papel a pessoa está fazendo.
// Fora do modo, nenhuma tela mostra atalhos de exemplo: o produto fica limpo.
// O passo sai da rota e do que já existe na tela (data-campo), sem mexer na lógica das telas.
import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { emDemonstracao, enderecoSemDemo, sairDaDemonstracao } from "@/lib/demo";

type Passo = { n: 1 | 2 | 3 | 4; papel: "maria" | "imobiliaria"; texto: string; acao: string; fazer: () => void };

export function TrilhoDemo() {
  const t = useTranslations("comum.demo");
  const locale = useLocale();
  const [ativo, setAtivo] = useState(false);
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    setAtivo(emDemonstracao());
    // O trilho cola logo abaixo do cabeçalho fixo, qualquer que seja a altura dele.
    const medir = () => {
      const cabecalho = document.querySelector(".cabecalho") as HTMLElement | null;
      if (cabecalho) document.documentElement.style.setProperty("--altura-cabecalho", `${cabecalho.offsetHeight}px`);
    };
    medir();
    window.addEventListener("resize", medir);
    // As telas do comprovante mudam sem trocar de rota: o passo acompanha o que aparece.
    const observador = new MutationObserver(() => setVersao((v) => v + 1));
    observador.observe(document.body, { childList: true, subtree: true });
    return () => {
      observador.disconnect();
      window.removeEventListener("resize", medir);
    };
  }, []);

  if (!ativo) return null;
  void versao;

  const rota = location.pathname.replace(`/${locale}`, "") || "/";
  const tem = (campo: string) => document.querySelector(`[data-campo="${campo}"]`) !== null;
  const clicar = (seletor: string) => (document.querySelector(seletor) as HTMLElement | null)?.click();
  const rolar = (seletor: string) =>
    document.querySelector(seletor)?.scrollIntoView({ behavior: "smooth", block: "center" });

  let passo: Passo | null = null;
  if (rota.startsWith("/cota")) {
    const carteira = new URLSearchParams(location.search).get("carteira") ?? "";
    passo = {
      n: 1,
      papel: "maria",
      texto: t("p1"),
      acao: t("a1"),
      fazer: () => location.assign(`/${locale}/provar#carteira=${carteira}`),
    };
  } else if (rota.startsWith("/provar")) {
    if (tem("comprovante")) {
      passo = { n: 3, papel: "maria", texto: t("p3b"), acao: t("a3b"), fazer: () => clicar('[data-campo="duas-partes"]') };
    } else if (tem("pedido")) {
      passo = { n: 3, papel: "maria", texto: t("p3"), acao: t("a3"), fazer: () => {
          rolar('[data-campo="gerar"]');
          clicar('[data-campo="gerar"] button');
        } };
    } else {
      passo = { n: 2, papel: "imobiliaria", texto: t("p2"), acao: t("a2"), fazer: () => clicar('[data-campo="simular"] button') };
    }
  } else if (rota.startsWith("/verificar")) {
    passo = {
      n: 4,
      papel: "imobiliaria",
      texto: t("p4"),
      acao: t("a4"),
      fazer: () => {
        sairDaDemonstracao();
        location.assign(`/${locale}`);
      },
    };
  }
  if (!passo) return null;
  const chave = `${passo.n}-${passo.texto}`;
  const pose =
    passo.n === 1 ? "prancheta" : passo.n === 2 ? "comparando" : passo.n === 4 ? "ola" : passo.texto === t("p3b") ? "cofrinho" : "explicando";
  if (typeof window !== "undefined" && (window as { __passoDemo?: string }).__passoDemo !== chave) {
    const primeiro = (window as { __passoDemo?: string }).__passoDemo === undefined;
    (window as { __passoDemo?: string }).__passoDemo = chave;
    if (!primeiro) setTimeout(() => scrollTo({ top: 0, behavior: "smooth" }), 50);
  }

  return (
    <aside className="trilho" aria-label={t("rotulo")} data-papel={passo.papel}>
      <div className="trilho-dentro">
        <ol className="trilho-pontos" aria-label={t("passo", { n: passo.n })}>
          {[1, 2, 3, 4].map((i) => (
            <li key={i} data-estado={i < passo.n ? "feito" : i === passo.n ? "agora" : "depois"} />
          ))}
        </ol>
        {/* A Lina aparece a cada etapa, numa pose que combina com o passo, e fala o texto dele. */}
        <div className="trilho-fala">
          {/* eslint-disable-next-line @next/next/no-img-element -- imagem local pequena do kit */}
          <img key={chave} className="trilho-lina" src={`/lina/lina-${pose}.webp`} width={80} height={120} alt="" />
          <div className="trilho-balao">
            <p className="trilho-papel">
              <span>{t("passo", { n: passo.n })}</span> · <strong>{t(`papel.${passo.papel}`)}</strong>
            </p>
            <p className="trilho-texto" aria-live="polite">
              {passo.texto}
            </p>
          </div>
        </div>
        <div className="trilho-acoes">
          <button type="button" className="botao botao-primario" onClick={passo.fazer}>
            {passo.acao}
          </button>
          <button
            type="button"
            className="trilho-sair"
            onClick={() => {
              sairDaDemonstracao();
              location.assign(enderecoSemDemo());
            }}
          >
            {t("sair")}
          </button>
        </div>
      </div>
    </aside>
  );
}
