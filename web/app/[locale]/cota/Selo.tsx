import { getTranslations } from "next-intl/server";
import type { Selo as CodigoSelo } from "@hacklab/nucleo";
import s from "./cota.module.css";

// Selo da seção 4.1: ponto colorido + texto. A cor nunca anda sozinha: o texto diz o selo, e o
// "não confirmado" tem forma própria (anel), para quem não distingue cores.
export async function Selo({ selo }: { selo: CodigoSelo }) {
  const t = await getTranslations("extrato.selo");
  return <span className={`${s.selo} ${s[`selo${selo}`]}`}>{t(selo)}</span>;
}
