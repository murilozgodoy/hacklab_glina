import { getTranslations } from "next-intl/server";
import { Icone } from "@/components/Icone";

// Moldura das páginas que ainda não têm conteúdo. Some quando a tela de verdade chegar.
export async function EmBreve({
  locale,
  titulo,
  texto,
}: {
  locale: string;
  titulo: string;
  texto: string;
}) {
  const t = await getTranslations("comum");
  return (
    <main id="conteudo">
      {/* <a> comum: estas páginas podem estar isoladas (seção 5.2). */}
      <a className="voltar" href={`/${locale}`}>
        <Icone nome="voltar" tamanho={20} />
        {t("voltar")}
      </a>
      <h1>{titulo}</h1>
      <div className="cartao em-breve" role="status">
        <Icone nome="relogio" />
        <p>{texto}</p>
      </div>
    </main>
  );
}
