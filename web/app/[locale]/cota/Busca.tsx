import { getTranslations } from "next-intl/server";
import { BuscaCampo } from "./BuscaCampo";
import type { Exemplo } from "./dados";

// A consulta de uma carteira (campo de endereço e contas de exemplo). Os textos vêm dos catálogos
// aqui, no servidor; o comportamento (preencher o campo, consultar na mesma página) fica em BuscaCampo.
export async function Busca({
  locale,
  digitado,
  exemplos,
  idErro,
  temResposta,
  passo,
}: {
  locale: string;
  digitado: string;
  exemplos: Exemplo[];
  /** id do aviso de endereço errado, para o leitor de tela ligar o aviso ao campo. */
  idErro: string | null;
  /** já há uma resposta na tela (extrato ou carteira sem movimentação) */
  temResposta: boolean;
  /** passo de "Como a cota funciona" que a consulta continua mostrando, se houver */
  passo: string | null;
}) {
  const t = await getTranslations("extrato.busca");
  const te = await getTranslations("extrato.exemplo");
  return (
    <BuscaCampo
      locale={locale}
      digitado={digitado}
      passo={passo}
      idErro={idErro}
      temResposta={temResposta}
      contas={exemplos.map((e) => ({ carteira: e.carteira, rotulo: t(`exemplo.${e.chave}`), curto: te(`${e.chave}.nome`) }))}
      textos={{
        resumo: t("outra"),
        rotulo: t("rotulo"),
        dica: t("dica"),
        botao: t("botao"),
        exemplos: t("exemplos"),
        ouEscolha: t("ouEscolha"),
      }}
    />
  );
}
