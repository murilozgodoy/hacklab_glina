"use client";

import { usePathname } from "next/navigation";
import type { MouseEvent } from "react";
import { routing } from "@/i18n/routing";

// Nomes de idioma ficam no próprio idioma (padrão de seletor), por isso não vêm do catálogo.
const nomes: Record<string, string> = { pt: "Português", en: "English", es: "Español" };

/** Troca o prefixo de idioma do caminho atual: /pt/cota -> /en/cota. */
function caminhoEm(caminho: string, locale: string): string {
  const partes = caminho.split("/");
  if (routing.locales.includes(partes[1] as (typeof routing.locales)[number])) {
    partes[1] = locale;
    return partes.join("/") || `/${locale}`;
  }
  return `/${locale}`;
}

// <a> comum (e não next/link): trocar de idioma recarrega a página,
// o que mantém o isolamento correto em /provar e /verificar (seção 5.2).
export function SeletorIdioma({ atual, rotulo }: { atual: string; rotulo: string }) {
  const caminho = usePathname() ?? `/${atual}`;

  // Mantém a busca e o fragmento (o comprovante viaja no #) ao trocar de idioma.
  function aoTocar(evento: MouseEvent<HTMLAnchorElement>) {
    const { search, hash } = window.location;
    if (!search && !hash) return;
    evento.preventDefault();
    window.location.href = evento.currentTarget.pathname + search + hash;
  }

  return (
    <nav className="idiomas" aria-label={rotulo}>
      {routing.locales.map((locale) =>
        locale === atual ? (
          <span key={locale} aria-current="true" lang={locale} title={nomes[locale]}>
            <abbr title={nomes[locale]} style={{ textDecoration: "none" }}>
              {locale.toUpperCase()}
            </abbr>
          </span>
        ) : (
          <a
            key={locale}
            href={caminhoEm(caminho, locale)}
            hrefLang={locale}
            lang={locale}
            // O nome acessível começa pelo texto visível ("EN, English"): quem usa comando de voz diz "EN"
            // (WCAG 2.5.3, achado do axe-core em 01/12).
            aria-label={`${locale.toUpperCase()}, ${nomes[locale]}`}
            onClick={aoTocar}
          >
            {locale.toUpperCase()}
          </a>
        ),
      )}
    </nav>
  );
}
