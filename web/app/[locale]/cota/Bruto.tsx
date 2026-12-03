import { getTranslations } from "next-intl/server";
import { trechoUsado, type FraseNaTela } from "./extrato";
import { textoDeBytes32 } from "./formatar";

export { trechoUsado };
import s from "./cota.module.css";

// Leitura em duas camadas (seção 4.8): a movimentação como o registro público a guarda,
// com cada campo ligado ao trecho da frase que ele explica.
export async function TabelaBruta({ frase }: { frase: FraseNaTela }) {
  const te = await getTranslations("extrato");
  return (
    <table className={s.tabelaBruta}>
      <thead>
        <tr>
          <th scope="col">{te("bruto.campo")}</th>
          <th scope="col">{te("bruto.valor")}</th>
          <th scope="col">{te("bruto.naFrase")}</th>
        </tr>
      </thead>
      <tbody>
        {frase.bruto.map((b) => {
          const usado = trechoUsado(frase, b.trecho);
          return (
            <tr key={b.campo} className={usado ? s.usado : undefined}>
              <td>
                <code>{b.campo}</code>
              </td>
              <td>
                <code>{b.valor}</code>
                {b.campo.endsWith(".refPagamento") && textoDeBytes32(b.valor) && (
                  <>
                    <br />
                    {te("bruto.emTexto", { texto: textoDeBytes32(b.valor)! })}
                  </>
                )}
              </td>
              <td data-rotulo={te("bruto.naFrase")}>{te(`bruto.trecho.${usado ? b.trecho : "nenhum"}`)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
