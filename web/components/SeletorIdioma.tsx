import { routing } from "@/i18n/routing";

const nomes: Record<string, string> = { pt: "Português", en: "English", es: "Español" };

// <a> comum (e não next/link): troca de idioma recarrega a página,
// o que mantém o isolamento correto em /provar e /verificar.
export function SeletorIdioma({ atual }: { atual: string }) {
  return (
    <>
      {routing.locales.map((locale) =>
        locale === atual ? (
          <strong key={locale}>{nomes[locale]}</strong>
        ) : (
          <a key={locale} href={`/${locale}`} hrefLang={locale}>
            {nomes[locale]}
          </a>
        ),
      )}
    </>
  );
}
