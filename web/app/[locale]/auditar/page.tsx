import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { metadadosDaTela } from "@/lib/metadados";
import { Auditor } from "./Auditor";

// "Audite e tente fraudar": qualquer pessoa refaz a conta da foto do dia e tenta enganar o comprovante.
// Página isolada com COOP/COEP (next.config.ts), porque o motor do comprovante roda aqui: chegar sempre
// por <a href>, nunca por next/link (ADR 0011).
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return metadadosDaTela(locale, "auditar");
}

export default async function Auditar({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main id="conteudo">
      <Auditor locale={locale} />
    </main>
  );
}
