import { getTranslations, setRequestLocale } from "next-intl/server";

// Gera o pedido e confere comprovante, raiz, mínimo e nullifier (pessoa B). Página isolada com COOP/COEP.
export default async function Verificar({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("verificar");

  return (
    <main>
      <h1>{t("titulo")}</h1>
      <p>{t("emBreve")}</p>
    </main>
  );
}
