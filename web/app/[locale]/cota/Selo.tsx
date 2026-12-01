import { getTranslations } from "next-intl/server";
import type { Selo as CodigoSelo } from "@hacklab/nucleo";

// Selo da seção 4.1: etiqueta global (.selo em globals.css) com símbolo próprio por selo
// (✓, i, !) e texto. A cor nunca anda sozinha: o texto diz o selo e a forma muda com ele.
export async function Selo({ selo }: { selo: CodigoSelo }) {
  const t = await getTranslations("extrato.selo");
  return (
    <span className="selo" data-selo={selo}>
      {t(selo)}
    </span>
  );
}
