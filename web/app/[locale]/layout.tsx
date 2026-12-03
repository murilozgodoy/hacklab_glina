import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { SeletorIdioma } from "@/components/SeletorIdioma";
import { TrilhoDemo } from "@/components/TrilhoDemo";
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
  themeColor: "#f3f4f7",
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
    // Favicon: o símbolo preto da home, só em preto (SVG e .ico para navegador antigo).
    icons: {
      icon: [
        { url: "/marca/favicon.svg", type: "image/svg+xml" },
        { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
      ],
      apple: "/marca/apple-icon.png",
    },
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
              {/* Símbolo da marca VELO; alt vazio porque o nome vem escrito ao lado. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/marca/velo-simbolo.svg" alt="" width={30} height={30} />
              <span>{t("marca")}</span>
            </a>
            {/* FICTÍCIO sempre visível (seção 2.7), agora no cabeçalho: nunca cobre o conteúdo nem o
                botão principal. <details> nativo, sem JavaScript, para valer também em /provar e /verificar. */}
            <details className="ficticio">
              <summary>{t("ficticio.curto")}</summary>
              <div className="ficticio-painel">
                <h2>{t("ficticio.titulo")}</h2>
                <ul>
                  <li>{t("ficticio.rede")}</li>
                  <li>{t("ficticio.dados")}</li>
                  <li>{t("ficticio.investimento")}</li>
                </ul>
              </div>
            </details>
            <SeletorIdioma atual={locale} rotulo={t("idioma")} />
          </div>
        </header>
        <NextIntlClientProvider>
          <TrilhoDemo />
          {children}
        </NextIntlClientProvider>
        <footer className="rodape">
          <div className="rodape-dentro">
            <p>{t("rodape")}</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
