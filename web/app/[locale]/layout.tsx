import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { SeletorIdioma } from "@/components/SeletorIdioma";
import { Icone } from "@/components/Icone";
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
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f4ef" },
    { media: "(prefers-color-scheme: dark)", color: "#0e141b" },
  ],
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
            <div className="marca-bloco">
              {/* <a> comum: o layout também envolve /provar e /verificar (seção 5.2). */}
              <a className="marca" href={`/${locale}`}>
                <Icone nome="escudo" tamanho={28} />
                <span>{t("marca")}</span>
              </a>
              {/* FICTÍCIO sempre visível (seção 2.7), sem faixa: etiqueta que abre a explicação.
                  <details> nativo, sem JavaScript, para valer também em /provar e /verificar. */}
              <details className="ficticio">
                <summary>
                  {t("ficticio.etiqueta")}
                  <span className="ficticio-extra">{t("ficticio.extra")}</span>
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
            <SeletorIdioma atual={locale} rotulo={t("idioma")} />
          </div>
        </header>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
        <footer className="rodape">
          <div className="rodape-dentro">
            <p>{t("rodape")}</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
