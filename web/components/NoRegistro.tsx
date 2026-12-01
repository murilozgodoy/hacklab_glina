// Atalho para conferir um dado no registro público, no explorador da rede de teste.
// Pedido do Gabriel (01/12): toda informação que a tela mostra leva à sua comprovação, com um ícone
// pequeno (a lupa com o ✓) e um texto curto. No modo compacto, o texto fica só para leitor de tela.
// Abre em outra aba; é sempre <a href> comum (ADR 0011), nunca next/link.
import { useTranslations } from "next-intl";
import { Icone } from "./Icone";

type Props = {
  /** Endereço no explorador (https). Sem endereço válido, nada é desenhado. */
  href: string | null | undefined;
  /** Texto do link; padrão: "Conferir no registro público". */
  rotulo?: string;
  /** Só o ícone na tela; o texto continua para leitor de tela e no title. */
  compacto?: boolean;
  className?: string;
};

export function NoRegistro({ href, rotulo, compacto = false, className }: Props) {
  const t = useTranslations("comum.noRegistro");
  if (!href || !/^https:\/\//i.test(href)) return null;
  const texto = rotulo ?? t("rotulo");
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={["no-registro", compacto ? "no-registro-compacto" : "", className ?? ""].filter(Boolean).join(" ")}
      title={texto}
      data-no-registro=""
    >
      <Icone nome="confere" tamanho={16} />
      <span className={compacto ? "so-leitor" : undefined}>{texto}</span>
      <span className="so-leitor"> {t("novaAba")}</span>
    </a>
  );
}
