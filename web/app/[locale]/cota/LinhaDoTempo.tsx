import { getTranslations } from "next-intl/server";
import { NoRegistro } from "@/components/NoRegistro";
import { formatarCotas, paramsParaTela } from "@hacklab/nucleo";
import { tipoParaALina, type FraseNaTela } from "./extrato";
import { encurtarEndereco } from "./formatar";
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

const FUSO = "America/Sao_Paulo";
/** Dia por extenso, no fuso de Brasília: o cabeçalho de cada grupo de lançamentos. */
function diaDe(iso: string | undefined, idioma: string): string {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(idioma, { timeZone: FUSO, day: "numeric", month: "long", year: "numeric" }).format(d);
}
function horaDe(iso: string | undefined, idioma: string): string {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(idioma, { timeZone: FUSO, hour: "2-digit", minute: "2-digit" }).format(d);
}
/** Agrupa as frases por dia, na ordem em que vêm (da mais antiga para a mais recente). */
function porDia(frases: FraseNaTela[], idioma: string): { dia: string; frases: FraseNaTela[] }[] {
  const grupos: { dia: string; frases: FraseNaTela[] }[] = [];
  for (const f of frases) {
    const dia = diaDe(f.params["dataHora"], idioma);
    const ultimo = grupos.at(-1);
    if (ultimo && ultimo.dia === dia) ultimo.frases.push(f);
    else grupos.push({ dia, frases: [f] });
  }
  return grupos;
}

/** O ícone da linha: entrada, saída, preço publicado ou nada movido. */
function iconeDe(f: FraseNaTela): "entrada" | "saida" | "preco" | "nada" {
  if (f.chave.startsWith("evento.valor.")) return "preco";
  if (f.movimento === "ENTRADA") return "entrada";
  if (f.movimento === "SAIDA") return "saida";
  return "nada";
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
          {/* Legenda uma vez só; a lista vem da mais recente para a mais antiga, como num extrato de banco. */}
          <p className={s.secaoIntro}>
            {te("legenda")} · {te("toque")}
          </p>
          {porDia([...frases].reverse(), idioma).map((grupo) => (
            <section key={grupo.dia || "sem-data"} className={s.dia} aria-label={grupo.dia || undefined}>
              {grupo.dia && <h3 className={s.diaTitulo}>{grupo.dia}</h3>}
              <ol className={s.movimentos}>
                {grupo.frases.map((f) => (
                  <li key={f.eventoId} id={`evento-${f.eventoId}`} className={s.mov}>
                    {/* A linha inteira é o toque: título curto, hora e marca do selo; o valor à direita.
                        A frase completa, os complementos, a Lina e o registro original abrem embaixo. */}
                    <details className={s.movDetalhes}>
                      <summary className={s.movResumo}>
                        <span className={s.movIcone} data-tipo={iconeDe(f)} aria-hidden="true" />
                        <span className={s.movMeio}>
                          <span className={s.movTitulo}>{t(`extrato.curto.${f.chave.slice("evento.".length)}`, paramsDaFrase(f.params, idioma))}</span>
                          <span className={s.movSub}>
                            {f.params["dataHora"] && <time dateTime={f.params["dataHora"]}>{horaDe(f.params["dataHora"], idioma)}</time>}
                            <Selo selo={f.selo} discreto />
                            {f.complementos
                              ?.filter((c) => c.selo !== f.selo)
                              .map((c) => <Selo key={c.chave} selo={c.selo} discreto />)}
                            {!f.confirmada && <span className={s.pendente}>{te("linha.aguardando")}</span>}
                          </span>
                        </span>
                        <span className={s.movValor}>
                          {f.params["valorPosicao"] !== undefined ? (
                            <span className={`${s.qtd} ${s.qtdNENHUM}`}>
                              {te("linha.posicao", { valor: paramsDaFrase(f.params, idioma)["valorPosicao"]! })}
                            </span>
                          ) : (
                            <span className={`${s.qtd} ${f.movimento === "NENHUM" ? s.qtdNENHUM : ""} ${f.movimento === "ENTRADA" ? s.qtdEntrada : ""}`}>
                              {quantidadeComSinal(f, idioma)}
                            </span>
                          )}
                          {f.params["saldoDepois"] !== undefined && (
                            <span className={s.saldoApos}>
                              {te("linha.saldoDepois", paramsParaTela({ quantidade: f.params["saldoDepois"] }, idioma))}
                            </span>
                          )}
                        </span>
                      </summary>
                      <div className={s.movAberto}>
                        <p className={s.movTexto}>{t(f.chave, paramsDaFrase(f.params, idioma))}</p>
                        <p className={s.movSelos}>
                          <Selo selo={f.selo} />
                        </p>
                        {f.complementos?.map((c) => (
                          <p key={c.chave} className={s.movComplemento} data-complemento={c.selo}>
                            <Selo selo={c.selo} discreto /> {t(c.chave, paramsDaFrase(c.params, idioma))}
                          </p>
                        ))}
                        {!f.confirmada && <p className={s.movNota}>{te("linha.aguardandoExplica")}</p>}
                        {f.chave.startsWith("evento.tentativa.") && <p className={s.movNota}>{te("linha.tentativa")}</p>}
                        <NoRegistro href={f.linkProva} rotulo={te("linha.verRegistro")} />
                        {f.anomalias.map((id) => (
                          <a key={id} href={`#atencao-${id}`} className={s.alerta}>
                            {te("linha.verAtencao")}
                          </a>
                        ))}
                        <LinaExplica chave={f.chave} />
                        <details className={s.bruto}>
                          <summary>{te("verDetalhes")}</summary>
                          <p className={s.movNota}>
                            {te(f.chave.startsWith("evento.valor.") ? "bruto.explicaValor" : "bruto.explica")}
                          </p>
                          <TabelaBruta frase={f} />
                        </details>
                      </div>
                    </details>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </>
      )}
    </section>
  );
}
