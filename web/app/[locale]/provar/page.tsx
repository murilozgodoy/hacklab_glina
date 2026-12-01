import { RecarregarAoTrocarLink } from "@/components/RecarregarAoTrocarLink";
import { setRequestLocale } from "next-intl/server";
import { Provador } from "./Provador";

// Quem comprova gera o comprovante no próprio aparelho (seção 4.6). Página isolada com COOP/COEP
// (next.config.ts): chegar aqui sempre por <a href>, nunca por next/link (ADR 0011).
export default async function Provar({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <main id="conteudo">
      <Provador locale={locale} />
      <RecarregarAoTrocarLink />
    </main>
  );
}
