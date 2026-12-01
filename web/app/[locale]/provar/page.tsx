import type { Metadata } from "next";
import { metadadosDaTela } from "@/lib/metadados";
import { RecarregarAoTrocarLink } from "@/components/RecarregarAoTrocarLink";
import { setRequestLocale } from "next-intl/server";
import { Provador } from "./Provador";

// Quem comprova gera o comprovante no próprio aparelho (seção 4.6). Página isolada com COOP/COEP
// (next.config.ts): chegar aqui sempre por <a href>, nunca por next/link (ADR 0011).
// Título da aba e prévia do link (WhatsApp, e-mail) com o texto desta tela e o aviso de dados fictícios.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return metadadosDaTela(locale, "provar");
}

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
