import { getTranslations } from "next-intl/server";
import type { FraseNaTela } from "./extrato";
import s from "./cota.module.css";

/** Nome do parâmetro que o campo explica -> rótulo no catálogo. */
const TRECHOS = new Set(["quantidade", "voce", "contraparte", "data", "motivo", "refPagamento", "dataFoto", "preco", "cambio"]);

/** O trecho que a frase de fato usa (o tradutor marca alguns que a frase não cita). */
export function trechoUsado(f: FraseNaTela, trecho: string): boolean {
  if (!TRECHOS.has(trecho)) return false;
  if (trecho === "voce" || trecho === "data") return true;
  if (trecho === "refPagamento") return false; // nenhuma frase cita a referência
  return trecho in f.params;
}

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
              </td>
              <td data-rotulo={te("bruto.naFrase")}>{te(`bruto.trecho.${usado ? b.trecho : "nenhum"}`)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
