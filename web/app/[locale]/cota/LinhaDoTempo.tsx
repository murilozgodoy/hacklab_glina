import { getTranslations } from "next-intl/server";
import { paramsParaTela } from "@hacklab/nucleo";
import { Icone, type NomeIcone } from "@/components/Icone";
import type { FraseNaTela } from "./extrato";
import { dataHoraLonga, encurtarEndereco } from "./formatar";
import { Selo } from "./Selo";
import s from "./cota.module.css";

function iconeDa(chave: string): NomeIcone {
  if (chave.startsWith("evento.emissao.")) return "nasce";
  if (chave.startsWith("evento.transferencia.")) return "muda";
  if (chave.startsWith("evento.bloqueio.") || chave.startsWith("evento.desbloqueio.")) return "bloqueio";
  if (chave.startsWith("evento.resgate.")) return "resgate";
  if (chave.startsWith("evento.tentativa.")) return "nao";
  return "extrato";
}

/** Nome do parâmetro que o campo explica -> rótulo no catálogo. */
const TRECHOS = new Set(["quantidade", "voce", "contraparte", "data", "motivo", "refPagamento"]);

/** Parâmetros prontos para o catálogo: quantidades no idioma e a outra carteira encurtada. */
export function paramsDaFrase(params: Record<string, string>, idioma: string): Record<string, string | number> {
  const p = paramsParaTela(params, idioma);
  if (typeof params["contraparte"] === "string") p["contraparte"] = encurtarEndereco(params["contraparte"]);
  return p;
}

export async function LinhaDoTempo({ frases, idioma }: { frases: FraseNaTela[]; idioma: string }) {
  const t = await getTranslations();
  const te = await getTranslations("extrato");

  return (
    <section className="secao" aria-labelledby="titulo-linha">
      <h2 id="titulo-linha">{te("linha.titulo")}</h2>
      <p>{te("linha.intro")}</p>
      <ol className={s.linha}>
        {frases.map((f) => (
          <li key={f.eventoId} id={`evento-${f.eventoId}`} className={s.item}>
            <span className={s.marcador}>
              <Icone nome={iconeDa(f.chave)} />
            </span>
            <div className={s.corpo}>
              {f.params["dataHora"] && (
                <p className={s.data}>
                  <time dateTime={f.params["dataHora"]}>{dataHoraLonga(f.params["dataHora"], idioma)}</time>
                </p>
              )}
              <p className={s.frase}>{t(f.chave, paramsDaFrase(f.params, idioma))}</p>
              <div className={s.selos}>
                <Selo selo={f.selo} />
                {!f.confirmada && (
                  <span className={s.aguardando} title={te("linha.aguardandoExplica")}>
                    <Icone nome="relogio" tamanho={18} />
                    {te("linha.aguardando")}
                  </span>
                )}
              </div>
              {!f.confirmada && <p className={s.nota}>{te("linha.aguardandoExplica")}</p>}
              {f.params["saldoDepois"] !== undefined && (
                <p className={s.saldoDepois}>
                  {te("linha.saldoDepois", paramsParaTela({ quantidade: f.params["saldoDepois"] }, idioma))}
                </p>
              )}
              {f.chave.startsWith("evento.tentativa.") && <p className={s.nota}>{te("linha.tentativa")}</p>}
              <div className={s.acoesItem}>
                <a href={f.linkProva} target="_blank" rel="noopener noreferrer">
                  {te("linha.verRegistro")}
                  <span aria-hidden="true"> ↗</span>
                </a>
                {f.anomalias.map((id) => (
                  <a key={id} href={`#atencao-${id}`} className={s.linkAtencao}>
                    <Icone nome="alerta" tamanho={18} />
                    {te("linha.verAtencao")}
                  </a>
                ))}
              </div>
              <details className={s.bruto}>
                <summary>{te("bruto.abrir")}</summary>
                <p className={s.nota}>{te("bruto.explica")}</p>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">{te("bruto.campo")}</th>
                      <th scope="col">{te("bruto.valor")}</th>
                      <th scope="col">{te("bruto.naFrase")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {f.bruto.map((b) => (
                      <tr key={b.campo} className={b.trecho ? s.destaque : undefined}>
                        <td>
                          <code>{b.campo}</code>
                        </td>
                        <td>
                          <code>{b.valor}</code>
                        </td>
                        <td>{te(`bruto.trecho.${TRECHOS.has(b.trecho) ? b.trecho : "nenhum"}`)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
