import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { mesclar, type Mensagens } from "./mesclar";
import { routing } from "./routing";

// en e es caem no português quando falta a chave (seção 4.9 do CLAUDE.md).
export default getRequestConfig(async ({ requestLocale }) => {
  const pedido = await requestLocale;
  const locale = hasLocale(routing.locales, pedido) ? pedido : routing.defaultLocale;

  // Catálogos próprios da /cota (`extrato`, `evento`), do explicador da rota / (`explicador`) e do
  // conector para assistentes (`assistente`), juntados ao do site.
  const pt = mesclar(
    (await import("../messages/pt.json")).default as Mensagens,
    mesclar(
      (await import("../messages/cota/pt.json")).default as Mensagens,
      mesclar(
        (await import("../messages/explicador/pt.json")).default as Mensagens,
        (await import("../messages/assistente/pt.json")).default as Mensagens,
      ),
    ),
  );
  const proprias =
    locale === "pt"
      ? {}
      : mesclar(
          (await import(`../messages/${locale}.json`)).default as Mensagens,
          mesclar(
            (await import(`../messages/cota/${locale}.json`)).default as Mensagens,
            mesclar(
              (await import(`../messages/explicador/${locale}.json`)).default as Mensagens,
              (await import(`../messages/assistente/${locale}.json`)).default as Mensagens,
            ),
          ),
        );

  return { locale, messages: mesclar(pt, proprias) };
});
