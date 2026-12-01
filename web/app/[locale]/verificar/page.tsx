import { RecarregarAoTrocarLink } from "@/components/RecarregarAoTrocarLink";
import { setRequestLocale } from "next-intl/server";
import { Verificador } from "./Verificador";

// Quem pede e confere o comprovante (seção 4.6). Página isolada com COOP/COEP (next.config.ts):
// chegar aqui sempre por <a href>, nunca por next/link (ADR 0011).
export default async function Verificar({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <main id="conteudo">
      <Verificador locale={locale} />
      <RecarregarAoTrocarLink />
    </main>
  );
}
