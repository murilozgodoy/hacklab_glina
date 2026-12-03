"use client";

// Botão flutuante da página inicial: leva à página "Pergunte ao seu assistente" (/assistente), que
// explica como ligar o extrato ao assistente de IA da pessoa. Não é um chat dentro do site.
// Escrito "MCP" (decisão do Gabriel, 02/12): aberto, "Conector MCP"; ao rolar, o ícone e "MCP".
// O ícone é desenhado por nós: o logo do Claude é marca da Anthropic e só pode ser usado com
// aprovação prévia (anthropic.com/legal/trademark-guidelines). O nome aparece só no texto, para dizer
// com o que funciona. Some quando o rodapé aparece, para não cobrir o texto dele.
import { useEffect, useState } from "react";
import s from "./explicador.module.css";

/** `sigla`: "Conector MCP" no idioma; no modo compacto (depois de rolar) fica só "MCP" ao lado do ícone. */
export function BotaoAssistente({ href, titulo, sigla, detalhe }: { href: string; titulo: string; sigla: string; detalhe: string }) {
  const [escondido, setEscondido] = useState(false);
  // Aberto (ícone e texto) no alto da página; ao rolar, vira só o ícone no canto, para cobrir menos.
  const [compacto, setCompacto] = useState(false);

  useEffect(() => {
    const aoRolar = () => setCompacto(window.scrollY > 40);
    aoRolar();
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => window.removeEventListener("scroll", aoRolar);
  }, []);

  useEffect(() => {
    const rodape = document.querySelector("footer");
    if (!rodape || typeof IntersectionObserver !== "function") return;
    const observador = new IntersectionObserver(([entrada]) => setEscondido(entrada?.isIntersecting ?? false));
    observador.observe(rodape);
    return () => observador.disconnect();
  }, []);

  return (
    // <a> comum (ADR 0011), como os outros links da inicial.
    <a
      className={s.flutuante}
      href={href}
      data-link="assistente"
      data-escondido={escondido ? "" : undefined}
      data-compacto={compacto ? "" : undefined}
      aria-label={`${sigla}. ${titulo}. ${detalhe}`}
      title={titulo}
      aria-hidden={escondido ? true : undefined}
      tabIndex={escondido ? -1 : undefined}
    >
      <span className={s.flutuanteIcone} aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* balão de conversa */}
          <path d="M20 12.5a7.5 7.5 0 0 1-11.2 6.5L4 20l1.1-4.3A7.5 7.5 0 1 1 20 12.5Z" />
          {/* brilho: o assistente de IA */}
          <path d="M12.5 8.5v3M11 10h3" />
          <path d="M9 13.5v1.6M8.2 14.3h1.6" />
        </svg>
      </span>
      <span className={s.flutuanteTexto}>
        <strong>{sigla}</strong>
        <span>{detalhe}</span>
      </span>
      <strong className={s.flutuanteSigla} aria-hidden="true">
        MCP
      </strong>
    </a>
  );
}
