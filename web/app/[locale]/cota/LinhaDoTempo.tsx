import { getTranslations } from "next-intl/server";
import { formatarCotas, paramsParaTela } from "@hacklab/nucleo";
import { tipoParaALina, type FraseNaTela } from "./extrato";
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

/** A Lina explica o tipo da frase, na camada expandida. Explica e não recomenda (seção 7.3). */
async function LinaExplica({ chave }: { chave: string }) {
  const tipo = tipoParaALina(chave);
  if (tipo === null) return null;
  const t = await getTranslations("extrato.lina");
  return (
    <figure className={s.linaExplica}>
      {/* eslint-disable-next-line @next/next/no-img-element -- imagem local pequena; proporção 2:3 do kit */}
      <img className={s.linaExplicaImg} src="/lina/lina-explicando.webp" width={40} height={60} alt="" loading="lazy" />
      <figcaption>
        <strong>{t("rotulo")}</strong> {t(tipo)}
      </figcaption>
    </figure>
  );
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
                    {f.params["valorPosicao"] !== undefined ? (
                      // Linha do valor da cota: nada se moveu; a coluna mostra o valor estimado da posição.
                      <span className={`${s.qtd} ${s.qtdNENHUM}`}>
                        {te("linha.posicao", { valor: paramsDaFrase(f.params, idioma)["valorPosicao"]! })}
                      </span>
                    ) : (
                      <span className={`${s.qtd} ${f.movimento === "NENHUM" ? s.qtdNENHUM : ""}`}>{quantidadeComSinal(f, idioma)}</span>
                    )}
                    {f.params["saldoDepois"] !== undefined && (
                      <span className={s.saldoApos}>
                        {te("linha.saldoDepois", paramsParaTela({ quantidade: f.params["saldoDepois"] }, idioma))}
                      </span>
                    )}
                  </p>
                </div>
                {/* O fato primeiro, com o selo dele (ADR 0014). */}
                <div className={s.movSelo}>
                  <Selo selo={f.selo} />
                  {!f.confirmada && (
                    <span className={s.pendente} title={te("linha.aguardandoExplica")}>
                      {te("linha.aguardando")}
                    </span>
                  )}
                </div>
                {/* Depois, os complementos: o que a gestora informou ou o que faltou, cada parte com o seu selo. */}
                {f.complementos?.map((c) => (
                  <p key={c.chave} className={s.movComplemento} data-complemento={c.selo}>
                    {/* Selo igual ao da frase (ex.: correção 🟡 com motivo 🟡) não se repete na tela. */}
                    {c.selo !== f.selo && <Selo selo={c.selo} />} {t(c.chave, paramsDaFrase(c.params, idioma))}
                  </p>
                ))}
                {!f.confirmada && <p className={s.movNota}>{te("linha.aguardandoExplica")}</p>}
                {f.chave.startsWith("evento.tentativa.") && <p className={s.movNota}>{te("linha.tentativa")}</p>}
                <div className={s.movPe}>
                  {f.linkProva && (
                    <a href={f.linkProva} target="_blank" rel="noopener noreferrer">
                      {te("linha.verRegistro")}
                      <span aria-hidden="true">&nbsp;↗</span>
                    </a>
                  )}
                  {f.anomalias.map((id) => (
                    <a key={id} href={`#atencao-${id}`} className={s.alerta}>
                      {te("linha.verAtencao")}
                    </a>
                  ))}
                </div>
                <details className={s.bruto}>
                  <summary>{te("bruto.abrir")}</summary>
                  <LinaExplica chave={f.chave} />
                  <p className={s.movNota}>
                    {te(f.chave.startsWith("evento.valor.") ? "bruto.explicaValor" : "bruto.explica")}
                  </p>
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
