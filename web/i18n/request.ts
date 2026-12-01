import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { routing } from "./routing";

type Mensagens = { [chave: string]: string | Mensagens };

// en e es caem no português quando falta a chave (seção 4.9 do CLAUDE.md).
function mesclar(base: Mensagens, sobre: Mensagens): Mensagens {
  const saida: Mensagens = { ...base };
  for (const [chave, valor] of Object.entries(sobre)) {
    const atual = saida[chave];
    saida[chave] =
      typeof valor === "object" && typeof atual === "object" ? mesclar(atual, valor) : valor;
  }
  return saida;
}

export default getRequestConfig(async ({ requestLocale }) => {
  const pedido = await requestLocale;
  const locale = hasLocale(routing.locales, pedido) ? pedido : routing.defaultLocale;

  // Catálogos próprios da /cota (`extrato`, `evento`) e do explicador da rota / (`explicador`), juntados ao do site.
  const pt = mesclar(
    (await import("../messages/pt.json")).default as Mensagens,
    mesclar(
      (await import("../messages/cota/pt.json")).default as Mensagens,
      (await import("../messages/explicador/pt.json")).default as Mensagens,
    ),
  );
  const proprias =
    locale === "pt"
      ? {}
      : mesclar(
          (await import(`../messages/${locale}.json`)).default as Mensagens,
          mesclar(
            (await import(`../messages/cota/${locale}.json`)).default as Mensagens,
            (await import(`../messages/explicador/${locale}.json`)).default as Mensagens,
          ),
        );

  return { locale, messages: mesclar(pt, proprias) };
});
