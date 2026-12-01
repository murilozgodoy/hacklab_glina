import { getTranslations } from "next-intl/server";
import type { Selo as CodigoSelo } from "@hacklab/nucleo";
import { Icone, type NomeIcone } from "@/components/Icone";

// Selo da seção 4.1: cor sempre junto de ícone e texto (quem não distingue cores entende igual).
const ESTILO: Record<CodigoSelo, { classe: string; icone: NomeIcone }> = {
  COMPROVADO: { classe: "selo-comprovado", icone: "certo" },
  INFORMADO: { classe: "selo-informado", icone: "informado" },
  NAO_CONFIRMADO: { classe: "selo-nao-confirmado", icone: "alerta" },
};

export async function Selo({ selo }: { selo: CodigoSelo }) {
  const t = await getTranslations("extrato.selo");
  const { classe, icone } = ESTILO[selo];
  return (
    <span className={`selo ${classe}`}>
      <Icone nome={icone} tamanho={18} />
      {t(selo)}
    </span>
  );
}
