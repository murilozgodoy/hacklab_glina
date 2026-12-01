import { getTranslations } from "next-intl/server";
import { formatarCotas, paramsParaTela } from "@hacklab/nucleo";
import type { FraseNaTela } from "./extrato";
import { dataHoraLonga, encurtarEndereco } from "./formatar";
import { Selo } from "./Selo";
import s from "./cota.module.css";

/** Nome do parâmetro que o campo explica -> rótulo no catálogo. */
const TRECHOS = new Set(["quantidade", "voce", "contraparte", "data", "motivo", "refPagamento"]);

/** Parâmetros prontos para o catálogo: quantidades no idioma e a outra carteira encurtada. */
function paramsDaFrase(params: Record<string, string>, idioma: string): Record<string, string | number> {
  const p = paramsParaTela(params, idioma);
  if (typeof params["contraparte"] === "string") p["contraparte"] = encurtarEndereco(params["contraparte"]);
  return p;
}

/** "+1.000", "−100" ou "—". O sinal é o caractere de menos de verdade, não o hífen. */
function quantidadeComSinal(f: FraseNaTela, idioma: string): string {
  const q = f.params["quantidade"];
  if (f.movimento === "NENHUM" || q === undefined) return "—";
  return `${f.movimento === "ENTRADA" ? "+" : "−"}${formatarCotas(q, idioma)}`;
}

export async function LinhaDoTempo({ frases, idioma }: { frases: FraseNaTela[]; idioma: string }) {
  const t = await getTranslations();
  const te = await getTranslations("extrato");

  return (
    <section className={s.secao} aria-labelledby="titulo-linha">
      <h2 id="titulo-linha" className={s.secaoTitulo}>
        {te("linha.titulo")}
        {frases.length > 0 && <span className={s.contagem}>{frases.length}</span>}
      </h2>
      {frases.length === 0 ? (
        <p className={s.tranquilo}>{te("linha.vazia")}</p>
      ) : (
        <>
          <p className={s.secaoIntro}>{te("linha.intro")}</p>
          <ol className={s.movimentos}>
            {frases.map((f) => (
              <li key={f.eventoId} id={`evento-${f.eventoId}`} className={s.mov}>
                {f.params["dataHora"] && (
                  <p className={s.movData}>
                    <time dateTime={f.params["dataHora"]}>{dataHoraLonga(f.params["dataHora"], idioma)}</time>
                  </p>
                )}
                <p className={s.movTexto}>{t(f.chave, paramsDaFrase(f.params, idioma))}</p>
                {/* A frase já diz a quantidade; a coluna é só para o olho, como num extrato. */}
                <p className={s.movValor} aria-hidden="true">
                  <span className={`${s.qtd} ${s[`qtd${f.movimento}`]}`}>{quantidadeComSinal(f, idioma)}</span>
                  {f.params["saldoDepois"] !== undefined && (
                    <span className={s.saldoApos}>
                      {te("linha.saldoDepois", paramsParaTela({ quantidade: f.params["saldoDepois"] }, idioma))}
                    </span>
                  )}
                </p>
                <div className={s.movPe}>
                  <Selo selo={f.selo} />
                  {!f.confirmada && (
                    <span className={s.pendente} title={te("linha.aguardandoExplica")}>
                      {te("linha.aguardando")}
                    </span>
                  )}
                  <a href={f.linkProva} target="_blank" rel="noopener noreferrer">
                    {te("linha.verRegistro")}
                    <span aria-hidden="true">&nbsp;↗</span>
                  </a>
                  {f.anomalias.map((id) => (
                    <a key={id} href={`#atencao-${id}`} className={s.alerta}>
                      {te("linha.verAtencao")}
                    </a>
                  ))}
                </div>
                {!f.confirmada && <p className={s.movNota}>{te("linha.aguardandoExplica")}</p>}
                {f.chave.startsWith("evento.tentativa.") && <p className={s.movNota}>{te("linha.tentativa")}</p>}
                <details className={s.bruto}>
                  <summary>{te("bruto.abrir")}</summary>
                  <p className={s.movNota}>{te("bruto.explica")}</p>
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">{te("bruto.campo")}</th>
                        <th scope="col">{te("bruto.valor")}</th>
                        <th scope="col">{te("bruto.naFrase")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {f.bruto.map((b) => {
                        // Só aponta para a frase o trecho que ela de fato usa.
                        const usado = TRECHOS.has(b.trecho) && (b.trecho === "voce" || b.trecho === "data" || b.trecho in f.params);
                        const visivel = usado && (b.trecho !== "refPagamento" || f.chave.includes("refPagamento"));
                        return (
                          <tr key={b.campo} className={visivel ? s.usado : undefined}>
                            <td>
                              <code>{b.campo}</code>
                            </td>
                            <td>
                              <code>{b.valor}</code>
                            </td>
                            <td>{te(`bruto.trecho.${visivel ? b.trecho : "nenhum"}`)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </details>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
