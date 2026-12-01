import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { SeletorIdioma } from "@/components/SeletorIdioma";
import { Icone } from "@/components/Icone";
import { previaDoSite } from "@/lib/metadados";
import "../globals.css";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

// viewport-fit=cover libera a tela inteira do iPhone; o CSS devolve as margens com env(safe-area-inset-*).
// Sem maximum-scale: a pessoa sempre pode dar zoom.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Tema claro sempre (PRODUCT.md): a barra do navegador acompanha o cabeçalho.
  themeColor: "#fdfcfa",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "comum" });
  return {
    title: { default: t("marca"), template: `%s · ${t("marca")}` },
    description: t("descricao"),
    // Prévia de link padrão (WhatsApp, e-mail), com o aviso de dados fictícios (lib/metadados.ts).
    openGraph: await previaDoSite(locale),
    formatDetection: { telephone: false, address: false, email: false },
  };
}

export default async function Layout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("comum");

  return (
    <html lang={locale}>
      <body>
        <a className="pular" href="#conteudo">
          {t("pular")}
        </a>
        <header className="cabecalho">
          <div className="cabecalho-dentro">
            {/* <a> comum: o layout também envolve /provar e /verificar (seção 5.2). */}
            <a className="marca" href={`/${locale}`}>
              <Icone nome="escudo" tamanho={28} />
              <span>{t("marca")}</span>
            </a>
            <SeletorIdioma atual={locale} rotulo={t("idioma")} />
          </div>
        </header>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
        <footer className="rodape">
          <div className="rodape-dentro">
            <p>{t("rodape")}</p>
          </div>
        </footer>
        {/* FICTÍCIO sempre visível (seção 2.7): linha fina fixa no pé da tela, fora do caminho.
            <details> nativo, sem JavaScript, para valer também em /provar e /verificar. */}
        <div className="ficticio-barra">
          <details className="ficticio">
            <summary>
              <span>
                {t("ficticio.etiqueta")} <span className="ficticio-extra">{t("ficticio.extra")}</span>
              </span>
              <span className="ficticio-mais">{t("ficticio.mais")}</span>
            </summary>
            <div className="ficticio-painel">
              <h2>{t("ficticio.titulo")}</h2>
              <ul>
                <li>{t("ficticio.rede")}</li>
                <li>{t("ficticio.dados")}</li>
                <li>{t("ficticio.investimento")}</li>
              </ul>
            </div>
          </details>
        </div>
      </body>
    </html>
  );
}
