import { setRequestLocale } from "next-intl/server";
import { Pedidor } from "./Pedidor";

// Quem pede o comprovante (fluxo "pedido de comprovação"). Página isolada com COOP/COEP (next.config.ts),
// porque a conferência roda aqui: chegar sempre por <a href>, nunca por next/link (ADR 0011).
export default async function Pedir({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main id="conteudo">
      <Pedidor locale={locale} />
    </main>
  );
}
