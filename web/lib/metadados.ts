// Título, descrição e prévia de link (Open Graph) de cada tela. Dono: C.
// Quando um link de pedido ou de comprovante é mandado por WhatsApp ou e-mail, o aplicativo monta um
// cartão de prévia com estes textos. Eles vêm do próprio catálogo da tela e sempre dizem que é uma
// demonstração com dados fictícios, para o link não parecer de um banco de verdade.
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

// "assistente.pagina": os textos da página /assistente ficam dentro do bloco `assistente` do catálogo.
export type TelaComPrevia = "provar" | "verificar" | "pedir" | "auditar" | "assistente.pagina";

export async function metadadosDaTela(locale: string, tela: TelaComPrevia): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: tela });
  const comum = await getTranslations({ locale, namespace: "comum" });
  const titulo = t("titulo");
  const descricao = `${t("explicacao")} ${comum("ficticio.etiqueta")}.`;
  return {
    title: titulo,
    description: descricao,
    openGraph: { title: titulo, description: descricao, siteName: comum("marca"), type: "website" },
  };
}

/** A prévia padrão das outras páginas: a marca, a descrição do site e o aviso de dados fictícios. */
export async function previaDoSite(locale: string): Promise<NonNullable<Metadata["openGraph"]>> {
  const comum = await getTranslations({ locale, namespace: "comum" });
  return {
    title: comum("marca"),
    description: `${comum("descricao")} ${comum("ficticio.etiqueta")}.`,
    siteName: comum("marca"),
    type: "website",
  };
}
