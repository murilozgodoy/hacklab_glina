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
          {/* Legenda uma vez só: o ✓ de cada linha é pequeno; o amarelo e o vermelho ficam cheios. */}
          <p className={s.secaoIntro}>
            {te("linha.intro")} {te("linha.comprovadoTudo")}
          </p>
          {porDia(frases, idioma).map((grupo) => (
            <section key={grupo.dia || "sem-data"} className={s.dia} aria-label={grupo.dia || undefined}>
              {grupo.dia && <h3 className={s.diaTitulo}>{grupo.dia}</h3>}
              <ol className={s.movimentos}>
                {grupo.frases.map((f) => (
                  <li key={f.eventoId} id={`evento-${f.eventoId}`} className={s.mov}>
                    <div className={s.movLinha}>
                      <p className={s.movTexto}>{t(f.chave, paramsDaFrase(f.params, idioma))}</p>
                      {/* A frase já diz a quantidade; a coluna é só para o olho, como num extrato. */}
                      <p className={s.movValor} aria-hidden="true">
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
                      </p>
                    </div>
                    {/* Uma linha só: hora, selo, dicas dos complementos e a evidência original a um clique. */}
                    <div className={s.movSelo}>
                      {f.params["dataHora"] && (
                        <time className={s.movHora} dateTime={f.params["dataHora"]}>
                          {horaDe(f.params["dataHora"], idioma)}
                        </time>
                      )}
                      <Selo selo={f.selo} discreto />
                      {f.complementos
                        ?.filter((c) => c.selo !== f.selo)
                        .map((c, i) => {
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
                      {!f.confirmada && (
                        <span className={s.pendente} title={te("linha.aguardandoExplica")}>
                          {te("linha.aguardando")}
                        </span>
                      )}
                      <NoRegistro href={f.linkProva} rotulo={te("linha.registro")} className={s.movRegistro} />
                      {f.anomalias.map((id) => (
                        <a key={id} href={`#atencao-${id}`} className={s.alerta}>
                          {te("linha.verAtencao")}
                        </a>
                      ))}
                    </div>
                    {/* O resto abre no toque: complementos com o mesmo selo, notas, a Lina e o registro bruto. */}
                    <details className={s.detalhesMov}>
                      <summary>{te("verDetalhes")}</summary>
                      {f.complementos
                        ?.filter((c) => c.selo === f.selo)
                        .map((c) => (
                          <p key={c.chave} className={s.movComplemento} data-complemento={c.selo}>
                            {t(c.chave, paramsDaFrase(c.params, idioma))}
                          </p>
                        ))}
                      {!f.confirmada && <p className={s.movNota}>{te("linha.aguardandoExplica")}</p>}
                      {f.chave.startsWith("evento.tentativa.") && <p className={s.movNota}>{te("linha.tentativa")}</p>}
                      <LinaExplica chave={f.chave} />
                      <p className={s.movNota}>
                        {te(f.chave.startsWith("evento.valor.") ? "bruto.explicaValor" : "bruto.explica")}
                      </p>
                      <TabelaBruta frase={f} />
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
