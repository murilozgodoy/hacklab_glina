import { getTranslations } from "next-intl/server";
import type { Exemplo } from "./dados";
import { encurtarEndereco } from "./formatar";
import s from "./cota.module.css";

// Formulário comum (GET): funciona sem JavaScript e o endereço fica no link, que dá para mandar.
export async function Busca({
  locale,
  digitado,
  exemplos,
  idErro,
}: {
  locale: string;
  digitado: string;
  exemplos: Exemplo[];
  /** id do aviso de endereço errado, para o leitor de tela ligar o aviso ao campo. */
  idErro: string | null;
}) {
  const t = await getTranslations("extrato.busca");
  const atual = digitado.trim().toLowerCase();
  return (
    <section className={s.busca} aria-label={t("rotulo")}>
      <form action={`/${locale}/cota`} method="get" role="search">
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

      {exemplos.length > 0 && (
        <>
          <p className={s.exemplosTitulo} id="titulo-exemplos">
            {t("exemplos")}
          </p>
          <ul className={s.exemplos} aria-labelledby="titulo-exemplos">
            {exemplos.map((e) => (
              <li key={e.carteira}>
                <a
                  className={s.exemplo}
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
      )}
    </section>
  );
}
