"use client";

import { useEffect } from "react";

// Quem chega por um link que aponta para uma movimentação (#evento-…) ou para um ponto de atenção
// já encontra a linha aberta: o navegador rola até ela, mas não abre o bloco sozinho.
// Só comportamento, nada na tela. Sem JavaScript, a linha continua lá, fechada e em destaque.
export function AbrirAlvo() {
  useEffect(() => {
    const abrir = () => {
      const id = decodeURIComponent(window.location.hash.replace(/^#/, ""));
      if (!id) return;
      const alvo = document.getElementById(id);
      if (!alvo) return;
      const bloco = alvo.tagName === "DETAILS" ? (alvo as HTMLDetailsElement) : alvo.querySelector("details");
      if (bloco && !bloco.open) bloco.open = true;
      const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      alvo.scrollIntoView({ behavior: suave ? "smooth" : "auto", block: "center" });
    };
    abrir();
    window.addEventListener("hashchange", abrir);
    return () => window.removeEventListener("hashchange", abrir);
  }, []);
  return null;
}
