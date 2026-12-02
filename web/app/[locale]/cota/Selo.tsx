import { getTranslations } from "next-intl/server";
import type { Selo as CodigoSelo } from "@hacklab/nucleo";

// Selo da seção 4.1: etiqueta global (.selo em globals.css) com símbolo próprio por selo
// (✓, i, !) e texto. A cor nunca anda sozinha: o texto diz o selo e a forma muda com ele.
// discreto (Caderneta, 02/12): na linha do tempo, o ✓ comprovado vira uma marca pequena, com o
// texto para leitor de tela e no title, para o 🟡 e o ⚠️ saltarem aos olhos. A legenda fica no
// topo da lista. Os outros selos continuam etiqueta cheia.
export async function Selo({ selo, discreto = false }: { selo: CodigoSelo; discreto?: boolean }) {
  const t = await getTranslations("extrato.selo");
  if (discreto && selo === "COMPROVADO") {
    return (
      <span className="selo selo-discreto" data-selo={selo} title={t(selo)}>
        <span className="so-leitor">{t(selo)}</span>
      </span>
    );
  }
  return (
    <span className="selo" data-selo={selo}>
      {t(selo)}
    </span>
  );
}
