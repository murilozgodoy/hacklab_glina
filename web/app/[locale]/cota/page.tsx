import { getTranslations, setRequestLocale } from "next-intl/server";

// Extrato: linha do tempo, selos, valor em reais e link para o explorador (pessoa C).
export default async function Cota({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("cota");

  return (
    <main>
      <h1>{t("titulo")}</h1>
      <p>{t("emBreve")}</p>
    </main>
  );
}
