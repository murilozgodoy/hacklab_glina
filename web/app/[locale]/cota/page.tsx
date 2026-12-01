import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmBreve } from "@/components/EmBreve";

// Extrato: linha do tempo, selos, valor em reais e link para o explorador (pessoa C).
export default async function Cota({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("cota");

  return <EmBreve locale={locale} titulo={t("titulo")} texto={t("emBreve")} />;
}
