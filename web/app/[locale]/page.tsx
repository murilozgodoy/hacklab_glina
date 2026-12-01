import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";

// Explicador do ciclo de vida da cota (seção 3.2): parte central, não enfeite.
export default async function Inicio({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("inicio");

  return (
    <main>
      <h1>{t("titulo")}</h1>
      <p>{t("subtitulo")}</p>
      <p><Link href="/cota">{t("verMinhaCota")}</Link></p>
      {/* <a> comum: /verificar precisa de carregamento completo (seção 5.2) */}
      <p><a href={`/${locale}/verificar`}>{t("verificar")}</a></p>
    </main>
  );
}
