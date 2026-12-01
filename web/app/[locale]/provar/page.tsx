import { getTranslations, setRequestLocale } from "next-intl/server";

// Gera o comprovante no navegador (pessoa B). Página isolada com COOP/COEP; conferir crossOriginIsolated ao abrir.
export default async function Provar({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("provar");

  return (
    <main>
      <h1>{t("titulo")}</h1>
      <p>{t("emBreve")}</p>
    </main>
  );
}
