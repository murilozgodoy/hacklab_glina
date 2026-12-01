import { getTranslations } from "next-intl/server";
import type { Exemplo } from "./dados";
import { encurtarEndereco } from "./formatar";
import s from "./cota.module.css";

// Formulário comum (GET): funciona sem JavaScript e o endereço fica no link, que dá para mandar.
export async function Busca({ locale, digitado, exemplos }: { locale: string; digitado: string; exemplos: Exemplo[] }) {
  const t = await getTranslations("extrato.busca");
  const atual = digitado.trim().toLowerCase();
  return (
    <section className={s.busca} aria-label={t("rotulo")}>
      <form action={`/${locale}/cota`} method="get" role="search">
        <label className={s.rotuloCampo} htmlFor="carteira">
          {t("rotulo")}
        </label>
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
            aria-describedby="dica-carteira"
          />
          <button type="submit" className="botao botao-primario">
            {t("botao")}
          </button>
        </div>
      </form>

      {exemplos.length > 0 && <p className={s.dica}>{t("exemplos")}</p>}
      <ul className={s.exemplos}>
        {exemplos.map((e) => (
          <li key={e.carteira}>
            <a
              className={s.exemplo}
              href={`/${locale}/cota?carteira=${e.carteira}`}
              aria-current={atual === e.carteira ? "true" : undefined}
            >
              <span>{t(`exemplo.${e.chave}`)}</span>
              <code>{encurtarEndereco(e.carteira)}</code>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
