import { getTranslations } from "next-intl/server";
import { formatarCotas, paramsParaTela } from "@hacklab/nucleo";
import type { FraseNaTela } from "./extrato";
import { dataHoraLonga, encurtarEndereco } from "./formatar";
import { Selo } from "./Selo";
import { TabelaBruta } from "./Bruto";
import s from "./cota.module.css";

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
                <div className={s.movLinha}>
                  <p className={s.movTexto}>{t(f.chave, paramsDaFrase(f.params, idioma))}</p>
                  {/* A frase já diz a quantidade; a coluna é só para o olho, como num extrato. */}
                  <p className={s.movValor} aria-hidden="true">
                    <span className={`${s.qtd} ${f.movimento === "NENHUM" ? s.qtdNENHUM : ""}`}>{quantidadeComSinal(f, idioma)}</span>
                    {f.params["saldoDepois"] !== undefined && (
                      <span className={s.saldoApos}>
                        {te("linha.saldoDepois", paramsParaTela({ quantidade: f.params["saldoDepois"] }, idioma))}
                      </span>
                    )}
                  </p>
                </div>
                {/* À vista só o que muda a leitura: ainda sem confirmação, ou um ponto de atenção. */}
                {(!f.confirmada || f.anomalias.length > 0) && (
                  <div className={s.movPe}>
                    {!f.confirmada && (
                      <span className={s.pendente} title={te("linha.aguardandoExplica")}>
                        {te("linha.aguardando")}
                      </span>
                    )}
                    {f.anomalias.map((id) => (
                      <a key={id} href={`#atencao-${id}`} className={s.alerta}>
                        {te("linha.verAtencao")}
                      </a>
                    ))}
                  </div>
                )}
                {/* O resto abre no toque (pedido do Nader, 01/12): selo, complementos, registro original e bruto. */}
                <details className={s.detalhesMov}>
                  <summary>{te("verDetalhes")}</summary>
                  {/* O fato primeiro, com o selo dele (ADR 0014); depois os complementos, na mesma linha.
                      O texto de cada complemento aparece ao passar o mouse, ao tocar ou ao chegar pelo teclado. */}
                  <div className={s.movSelo}>
                    <Selo selo={f.selo} />
                    {f.complementos?.map((c, i) => {
                      const id = `dica-${f.eventoId.replace(/[^a-zA-Z0-9]/g, "")}-${i}`;
                      return (
                        <span key={c.chave} className={s.dica} data-complemento={c.selo}>
                          <button type="button" className={s.dicaBotao} aria-describedby={id}>
                            <Selo selo={c.selo} />
                          </button>
                          <span id={id} role="tooltip" className={s.dicaTexto}>
                            {t(c.chave, paramsDaFrase(c.params, idioma))}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                  {/* A evidência original, logo depois do selo. */}
                  {f.linkProva && (
                    <div className={s.movPe}>
                      <a href={f.linkProva} target="_blank" rel="noopener noreferrer">
                        {te("linha.verRegistro")}
                        <span aria-hidden="true">&nbsp;↗</span>
                      </a>
                    </div>
                  )}
                  {!f.confirmada && <p className={s.movNota}>{te("linha.aguardandoExplica")}</p>}
                  {f.chave.startsWith("evento.tentativa.") && <p className={s.movNota}>{te("linha.tentativa")}</p>}
                  <p className={s.movNota}>{te("bruto.explica")}</p>
                  <TabelaBruta frase={f} />
                </details>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
