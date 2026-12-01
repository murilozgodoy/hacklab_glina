import { getTranslations } from "next-intl/server";
import type { Exemplo } from "./dados";
import { encurtarEndereco } from "./formatar";
import s from "./cota.module.css";

// Formulário comum (GET): funciona sem JavaScript e o endereço fica no link, que dá para mandar.
// Fica num bloco recolhível: com uma carteira consultada, a resposta vem primeiro e a busca
// fica fechada em "Consultar outra carteira"; sem carteira, ou com endereço errado, fica aberta.
export async function Busca({
  locale,
  digitado,
  exemplos,
  idErro,
  aberta,
  temResposta,
}: {
  locale: string;
  digitado: string;
  exemplos: Exemplo[];
  /** id do aviso de endereço errado, para o leitor de tela ligar o aviso ao campo. */
  idErro: string | null;
  /** aberta quando não há carteira consultada ou o endereço está errado */
  aberta: boolean;
  /** já há uma resposta na tela (extrato ou carteira sem movimentação) */
  temResposta: boolean;
}) {
  const t = await getTranslations("extrato.busca");
  const atual = digitado.trim().toLowerCase();
  const semResposta = !temResposta && exemplos.length > 0;

  const formulario = (
    <form action={`/${locale}/cota`} method="get" role="search">
      {semResposta && <p className={s.ouDigite}>{t("ouDigite")}</p>}
      <label htmlFor="carteira">{t("rotulo")}</label>
      <p id="dica-carteira" className={s.dica}>
        {t("dica")}
      </p>
      <div className={s.campoLinha}>
        <input
          id="carteira"
          name="carteira"
          className={s.campo}
          defaultValue={digitado}
          placeholder="0x…"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={idErro ? "true" : undefined}
          aria-describedby={idErro ? `dica-carteira ${idErro}` : "dica-carteira"}
        />
        <button type="submit" className="botao botao-primario">
          {t("botao")}
        </button>
      </div>
    </form>
  );

  const exemplosBloco =
    exemplos.length === 0 ? null : (
      <>
        <p className={s.exemplosTitulo} id="titulo-exemplos">
          {t(semResposta ? "escolhaExemplo" : "exemplos")}
        </p>
        <ul className={`${s.exemplos} ${semResposta ? s.exemplosPrimeiro : ""}`} aria-labelledby="titulo-exemplos">
          {exemplos.map((e) => (
            <li key={e.carteira}>
              <a
                className="escolha"
                href={`/${locale}/cota?carteira=${e.carteira}`}
                title={encurtarEndereco(e.carteira)}
                aria-current={atual === e.carteira ? "true" : undefined}
              >
                {t(`exemplo.${e.chave}`)}
              </a>
            </li>
          ))}
        </ul>
      </>
    );

  return (
    <details className={s.busca} open={aberta}>
      <summary>{t(temResposta ? "outra" : "uma")}</summary>
      <div className={s.buscaCorpo}>
        {/* Sem resposta na tela, as contas de exemplo vêm primeiro: um toque, nada para digitar. */}
        {semResposta && exemplosBloco}
        {formulario}
        {!semResposta && exemplosBloco}
      </div>
    </details>
  );
}
