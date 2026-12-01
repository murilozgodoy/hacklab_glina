import { setRequestLocale } from "next-intl/server";
import { Painel } from "./Painel";

// Ferramenta do time para medir o comprovante no aparelho (pessoa B). Não entra no menu.
// Página isolada com COOP/COEP (next.config.ts): chegar aqui sempre por <a href>, nunca next/link.
export default async function Diagnostico({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <main id="conteudo">
      <Painel locale={locale} />
    </main>
  );
}
