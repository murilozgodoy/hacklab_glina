import type { Metadata } from "next";
import { metadadosDaTela } from "@/lib/metadados";
import { setRequestLocale } from "next-intl/server";
import { RecarregarAoTrocarLink } from "@/components/RecarregarAoTrocarLink";
import { Pedidor } from "./Pedidor";

// Quem pede o comprovante (fluxo "pedido de comprovação"). Página isolada com COOP/COEP (next.config.ts),
// porque a conferência roda aqui: chegar sempre por <a href>, nunca por next/link (ADR 0011).
// Título da aba e prévia do link (WhatsApp, e-mail) com o texto desta tela e o aviso de dados fictícios.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return metadadosDaTela(locale, "pedir");
}

export default async function Pedir({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main id="conteudo">
      {/* Link novo na mesma aba ("#motivo=…&valor=…"): recarrega, para o formulário ler o preenchimento novo. */}
      <RecarregarAoTrocarLink />
      <Pedidor locale={locale} />
    </main>
  );
}
