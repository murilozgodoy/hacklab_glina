"use client";

// Tela de quem pede e confere o comprovante (seções 4.6 e 4.7 do CLAUDE.md, ADR 0025).
// Dono: C (Murilo), sobre a conferência do núcleo (conferirResposta). Sem servidor: o pedido e
// os comprovantes já vistos ficam no navegador de quem verifica (ADR 0012).
// Tela principal sem palavra técnica (seção 4.2); os detalhes ficam em "Como isso funciona?".
//
// Três resultados, nunca dois: confirmado, não confirmado e "não foi possível conferir".
// Consulta que falha não é comprovante falso.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { Aviso, CodigoFalha, Motivo, Pedido, ResultadoConferencia } from "@hacklab/nucleo";
import { CampoDeCodigo, NaoMostra } from "@/components/Comprovante";
import estilos from "@/components/comprovante.module.css";
import { armazenamentoLocal, ehSemDados, obterDados, type OrigemDosDados } from "@/lib/dados";
import { extrairCodigo, formatarData, formatarReais, formatarUnidades, lerReais } from "@/lib/formatos";
import { useIsolamento } from "@/lib/isolamento";
import { obterMotor, type EtapaMotor } from "@/lib/motor";

const MOTIVOS: Motivo[] = ["ALUGUEL", "FINANCIAMENTO", "EMPRESTIMO", "INVESTIDOR_QUALIFICADO"];
/** Sugestões de valor em reais para cada motivo (seção 4.3). */
const SUGESTOES: Record<Motivo, string[]> = {
  ALUGUEL: ["60000"],
  FINANCIAMENTO: ["60000", "150000"],
  EMPRESTIMO: ["60000", "150000"],
  INVESTIDOR_QUALIFICADO: ["1000000"],
};
/** Investidor qualificado: mais de R$ 1 milhão (Resolução CVM 30). Abaixo disso o pedido não faz sentido. */
const PISO_QUALIFICADO_BRL6 = 1_000_000_000_000n;

/** Falhas que a tela acusa antes de chegar à conferência do núcleo. */
type FalhaDaTela =
  | CodigoFalha
  | "SEM_PEDIDO"
  | "SEM_FOTO"
  | "VALOR_DO_PEDIDO_INVALIDO"
  | "VALOR_BAIXO_PARA_QUALIFICADO"
  | "E_UM_PEDIDO";
/** Falhas que não dizem nada sobre o comprovante: só que não deu para conferir. */
const SEM_VEREDITO: ReadonlySet<string> = new Set(["FONTE_INDISPONIVEL", "PROVA_NAO_CONFERIDA", "ERRO_INESPERADO", "COMPROVANTE_INCOMPLETO"]);
/** Avisos que fazem sentido mesmo quando o comprovante não foi confirmado. */
const AVISOS_SEMPRE: ReadonlySet<Aviso> = new Set<Aviso>(["VALOR_CORRIGIDO_DEPOIS", "VERSAO_ATUAL_INDISPONIVEL"]);

type Veredito = "sim" | "nao" | "indeterminado";
type PedidoFeito = { pedido: Pedido; codigo: string; guardado: boolean; dataISO: string | null };
type Conferido = { resultado: ResultadoConferencia; veredito: Veredito; codigo: FalhaDaTela | null; avisos: Aviso[]; grupo: number | null; ms: number };

function julgar(resultado: ResultadoConferencia): { veredito: Veredito; codigo: FalhaDaTela | null } {
  if (resultado.confirmado) return { veredito: "sim", codigo: null };
  const falhas = resultado.checagens.filter((c) => !c.ok).map((c) => c.codigo ?? "ERRO_INESPERADO");
  const definitiva = falhas.find((c) => !SEM_VEREDITO.has(c));
  return definitiva ? { veredito: "nao", codigo: definitiva } : { veredito: "indeterminado", codigo: falhas[0] ?? "ERRO_INESPERADO" };
}

// Recarregar a página ou trocar o idioma confere o mesmo comprovante de novo, na mesma aba.
// Isso não é uma reapresentação: a aba lembra o que ela mesma já conferiu e não repete o aviso.
const CHAVE_DESTA_ABA = "glina-d5.conferidos-nesta-aba";
function conferidosNestaAba(): string[] {
  try {
    const lido: unknown = JSON.parse(window.sessionStorage.getItem(CHAVE_DESTA_ABA) ?? "[]");
    return Array.isArray(lido) ? lido.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
function lembrarNestaAba(marca: string): void {
  try {
    window.sessionStorage.setItem(CHAVE_DESTA_ABA, JSON.stringify([...new Set([...conferidosNestaAba(), marca])].slice(-20)));
  } catch {
    // sem armazenamento: o aviso de repetição aparece ao recarregar, o que é só um excesso de cuidado
  }
}

export function Verificador({ locale }: { locale: string }) {
  const t = useTranslations("verificar");
  const tc = useTranslations("comprovante");
  const isolamento = useIsolamento();
  const pronto = isolamento === "isolado" || isolamento === "sem-isolamento";

  const [origem, setOrigem] = useState<OrigemDosDados | null>(null);
  // Produção sem contratos publicados: a tela diz isso e não oferece nada (nunca dado fictício).
  const [semDados, setSemDados] = useState(false);
  const [motivo, setMotivo] = useState<Motivo>("ALUGUEL");
  const [valor, setValor] = useState("60000");
  const valorDigitado = useRef(false);
  const [gerando, setGerando] = useState(false);
  const [feito, setFeito] = useState<PedidoFeito | null>(null);
  const [falhaDoPedido, setFalhaDoPedido] = useState<FalhaDaTela | null>(null);

  const [colado, setColado] = useState("");
  const [etapa, setEtapa] = useState<EtapaMotor | null>(null);
  const [conferindo, setConferindo] = useState(false);
  const [conferido, setConferido] = useState<Conferido | null>(null);
  const [falhaDaConferencia, setFalhaDaConferencia] = useState<{ veredito: Veredito; codigo: FalhaDaTela } | null>(null);
  const jaAbriuOLink = useRef(false);

  const comparacao = (estrito: boolean) => (estrito ? t("maisDe") : t("pelomenos"));

  async function gerarPedido(evento?: FormEvent) {
    evento?.preventDefault();
    if (!pronto || semDados || gerando) return;
    setFalhaDoPedido(null);
    setFeito(null);
    const valorBRL6 = lerReais(valor);
    if (valorBRL6 === null) {
      setFalhaDoPedido("VALOR_DO_PEDIDO_INVALIDO");
      return;
    }
    if (motivo === "INVESTIDOR_QUALIFICADO" && valorBRL6 < PISO_QUALIFICADO_BRL6) {
      setFalhaDoPedido("VALOR_BAIXO_PARA_QUALIFICADO");
      return;
    }
    setGerando(true);
    try {
      const nucleo = await import("@hacklab/nucleo");
      const dados = await obterDados();
      // Consulta que falha lança erro; "não existe" vem como null. São mensagens diferentes.
      const foto = await dados.fotoAtual();
      if (foto === null) {
        setFalhaDoPedido("SEM_FOTO");
        return;
      }
      const versao = await dados.fontes.versaoAtual(foto);
      const publicado = versao === null ? null : await dados.fontes.valor(foto, versao);
      if (publicado === null) {
        setFalhaDoPedido("VALOR_AUSENTE");
        return;
      }
      let pedido: Pedido;
      try {
        pedido = await nucleo.criarPedido({ motivo, valorBRL6, snapshotId: foto, valor: publicado });
      } catch {
        // O valor digitado já foi conferido acima: o que sobra é o preço publicado estar errado.
        setFalhaDoPedido("VALOR_INVALIDO");
        return;
      }
      const guardado = nucleo.criarRegistroLocal(armazenamentoLocal()).guardarPedido(pedido);
      setFeito({ pedido, codigo: nucleo.codificarPedido(pedido), guardado, dataISO: publicado.dataISO });
    } catch (erro) {
      if (ehSemDados(erro)) setSemDados(true);
      else setFalhaDoPedido("FONTE_INDISPONIVEL");
    } finally {
      setGerando(false);
    }
  }

  async function conferir(texto: string) {
    if (semDados) return;
    setFalhaDaConferencia(null);
    setConferido(null);
    const achado = extrairCodigo(texto);
    if (achado === null) {
      setFalhaDaConferencia({ veredito: "nao", codigo: "RESPOSTA_MALFORMADA" });
      return;
    }
    if (achado.tipo === "PEDIDO") {
      setFalhaDaConferencia({ veredito: "nao", codigo: "E_UM_PEDIDO" });
      return;
    }
    setConferindo(true);
    try {
      const nucleo = await import("@hacklab/nucleo");
      let dados;
      try {
        dados = await obterDados();
      } catch (erro) {
        // A fonte dos dados não carregou: não dá para conferir, e isso não diz nada sobre o comprovante.
        if (ehSemDados(erro)) setSemDados(true);
        else setFalhaDaConferencia({ veredito: "indeterminado", codigo: "FONTE_INDISPONIVEL" });
        return;
      }

      let resposta;
      try {
        resposta = nucleo.decodificarResposta(achado.codigo);
      } catch (erro) {
        // Cortado no caminho (o núcleo confere o tamanho da prova antes de decodificar): não dá para
        // conferir, e isso não diz que o comprovante é falso.
        if (erro instanceof nucleo.ErroDeFormato && erro.codigo === "COMPROVANTE_INCOMPLETO") {
          setFalhaDaConferencia({ veredito: "indeterminado", codigo: "COMPROVANTE_INCOMPLETO" });
        } else {
          setFalhaDaConferencia({ veredito: "nao", codigo: "RESPOSTA_MALFORMADA" });
        }
        return;
      }

      // O pedido é o que ESTE navegador guardou; se não deixaram guardar, vale o desta aba.
      const registro = nucleo.criarRegistroLocal(armazenamentoLocal());
      const daAba = feito?.pedido.desafio.toLowerCase() === resposta.desafio.toLowerCase() ? feito.pedido : null;
      const pedido = registro.pedidoDoDesafio(resposta.desafio) ?? daAba;
      if (pedido === null) {
        setFalhaDaConferencia({ veredito: "nao", codigo: "SEM_PEDIDO" });
        return;
      }

      const inicio = performance.now();
      const motor = await obterMotor({ aoProgredir: setEtapa });
      const resultado = await nucleo.conferirResposta({ pedido, resposta, motor, fontes: dados.fontes, nullifiers: registro });
      const ms = Math.round(performance.now() - inicio);
      const { veredito, codigo } = julgar(resultado);

      // Avisos: fora do "confirmado", só os que falam do preço. E a repetição não conta quando
      // é esta mesma aba conferindo de novo (recarregar, trocar o idioma).
      const marca = `${resposta.desafio.toLowerCase()}:${resposta.nullifier.toLowerCase()}`;
      const jaNestaAba = conferidosNestaAba().includes(marca);
      const avisos = resultado.avisos.filter((a) =>
        veredito === "sim" ? !(a === "NULLIFIER_REPETIDO" && jaNestaAba) : AVISOS_SEMPRE.has(a),
      );
      if (veredito === "sim") lembrarNestaAba(marca);

      // Grupo de anonimato: quantos cadeados tinham pelo menos aquele mínimo. Só com a foto
      // conferida contra a raiz publicada, senão o número não vale nada.
      let grupo: number | null = null;
      if (veredito === "sim" && resultado.dados?.minimo != null) {
        try {
          const id = resultado.dados.snapshotId;
          const fotoBaixada = await dados.foto(id);
          if (await nucleo.conferirFoto(fotoBaixada, await dados.fontes.raizPublicada(id))) {
            grupo = nucleo.grupoDeAnonimato(nucleo.validarFoto(fotoBaixada), resultado.dados.minimo);
          }
        } catch {
          grupo = null;
        }
      }
      setConferido({ resultado, veredito, codigo, avisos, grupo, ms });
    } catch (erro) {
      if (ehSemDados(erro)) setSemDados(true);
      else setFalhaDaConferencia({ veredito: "indeterminado", codigo: "ERRO_INESPERADO" });
    } finally {
      setConferindo(false);
      setEtapa(null);
    }
  }

  // Ao abrir: descobre de onde vêm os dados, mostra de novo o último pedido feito aqui e, se o
  // link trouxe um comprovante depois do "#", confere sozinho.
  useEffect(() => {
    if (!pronto || jaAbriuOLink.current) return;
    jaAbriuOLink.current = true;
    void (async () => {
      try {
        setOrigem((await obterDados()).origem);
      } catch (erro) {
        if (ehSemDados(erro)) {
          setSemDados(true);
          return;
        }
        // Falha passageira: a tela continua, e cada ação avisa se não conseguir consultar.
      }
      const nucleo = await import("@hacklab/nucleo");
      const ultimo = nucleo.criarRegistroLocal(armazenamentoLocal()).pedidos()[0];
      if (ultimo !== undefined) setFeito({ pedido: ultimo, codigo: nucleo.codificarPedido(ultimo), guardado: true, dataISO: null });
      const doLink = extrairCodigo(window.location.hash);
      if (doLink !== null) {
        setColado(doLink.codigo);
        await conferir(doLink.codigo);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto]);

  const linkDoPedido = feito && typeof window !== "undefined" ? `${window.location.origin}/${locale}/provar#${feito.codigo}` : "";
  const dados = conferido?.resultado.dados ?? null;
  const fim = conferido ? { veredito: conferido.veredito, codigo: conferido.codigo } : falhaDaConferencia;
  const semRegistro = conferido?.resultado.avisos.includes("REGISTRO_INDISPONIVEL") ?? false;

  return (
    <div className={estilos.bloco}>
      <h1>{t("titulo")}</h1>
      <p>{t("explicacao")}</p>
      {origem === "desenvolvimento" && <p className={estilos.aviso}>{tc("dadosDeDesenvolvimento")}</p>}
      {isolamento === "sem-isolamento" && <p className={estilos.aviso}>{tc("semIsolamento")}</p>}
      {!pronto && <p role="status">{tc("preparando")}</p>}
      {semDados && (
        <p role="alert" className={estilos.aviso} data-campo="sem-dados">
          {tc("semDados")}
        </p>
      )}

      <section className="cartao" aria-labelledby="passo-1">
        <form className={estilos.bloco} onSubmit={gerarPedido} noValidate>
          <h2 id="passo-1">{t("passo1")}</h2>
          <fieldset className={estilos.opcoes}>
            <legend>{t("motivo")}</legend>
            {MOTIVOS.map((m) => (
              <label key={m} className={estilos.opcao}>
                <input
                  type="radio"
                  name="motivo"
                  value={m}
                  checked={motivo === m}
                  onChange={() => {
                    setMotivo(m);
                    // Só troca o valor se a pessoa ainda não digitou o dela.
                    if (!valorDigitado.current) setValor(SUGESTOES[m][0]!);
                  }}
                />
                {tc(`motivo.${m}`)}
              </label>
            ))}
          </fieldset>
          <div className={estilos.campo}>
            <label htmlFor="valor">{t("valor")}</label>
            <input
              id="valor"
              className={estilos.texto}
              inputMode="decimal"
              autoComplete="off"
              value={valor}
              onChange={(evento) => {
                valorDigitado.current = true;
                setValor(evento.target.value);
              }}
            />
            <p className={estilos.linha}>
              <span className={estilos.suave}>{t("sugestoes")}</span>
              {SUGESTOES[motivo].map((s) => (
                <button
                  key={s}
                  type="button"
                  className="botao botao-secundario"
                  onClick={() => {
                    valorDigitado.current = false;
                    setValor(s);
                  }}
                >
                  {formatarReais(BigInt(s) * 1_000_000n, locale)}
                </button>
              ))}
            </p>
          </div>
          <p>
            <button type="submit" className="botao botao-primario" disabled={!pronto || semDados || gerando}>
              {gerando ? t("gerando") : t("gerarPedido")}
            </button>
          </p>
          {falhaDoPedido && (
            <p role="alert" className={estilos.aviso} data-campo="falha-do-pedido" data-codigo={falhaDoPedido}>
              {tc(`falha.${falhaDoPedido}`)}
            </p>
          )}
        </form>

        {feito && (
          <div className={estilos.bloco} data-campo="pedido" role="status">
            <h3>{feito.dataISO ? t("pedidoPronto") : t("ultimoPedido")}</h3>
            <p>
              {feito.dataISO
                ? t("resumoPedido", {
                    comparacao: comparacao(feito.pedido.motivo === "INVESTIDOR_QUALIFICADO"),
                    valor: formatarReais(BigInt(feito.pedido.valorBRL6), locale),
                    data: formatarData(feito.dataISO, locale),
                    motivo: tc(`motivo.${feito.pedido.motivo}`),
                  })
                : t("resumoPedidoSemData", {
                    comparacao: comparacao(feito.pedido.motivo === "INVESTIDOR_QUALIFICADO"),
                    valor: formatarReais(BigInt(feito.pedido.valorBRL6), locale),
                    motivo: tc(`motivo.${feito.pedido.motivo}`),
                  })}
            </p>
            <p>{t("enviar")}</p>
            <CampoDeCodigo id="link-do-pedido" rotulo={t("linkDoPedido")} valor={linkDoPedido} />
            {feito.guardado ? (
              <>
                {/* <a> comum: a página de destino precisa carregar o documento de novo (ADR 0011). */}
                <p>
                  <a className="botao botao-secundario" href={linkDoPedido} data-campo="duas-partes">
                    {t("duasPartes")}
                  </a>
                </p>
                <p className={estilos.suave}>{t("duasPartesExplicacao")}</p>
              </>
            ) : (
              // Sem onde guardar o pedido, sair desta aba perderia o pedido: o botão não é oferecido.
              <p className={estilos.aviso} data-campo="nao-guardou">
                {t("naoGuardou")}
              </p>
            )}
          </div>
        )}
      </section>

      <section className="cartao" aria-labelledby="passo-2">
        <form
          className={estilos.bloco}
          onSubmit={(evento) => {
            evento.preventDefault();
            if (pronto && !semDados && !conferindo && colado.trim() !== "") void conferir(colado);
          }}
        >
          <h2 id="passo-2">{t("passo2")}</h2>
          <div className={estilos.campo}>
            <label htmlFor="colado">{t("colar")}</label>
            <textarea id="colado" className={`${estilos.texto} ${estilos.codigo}`} value={colado} onChange={(evento) => setColado(evento.target.value)} />
          </div>
          <p>
            <button type="submit" className="botao botao-primario" disabled={!pronto || semDados || conferindo || colado.trim() === ""}>
              {conferindo ? t("conferindo") : t("conferir")}
            </button>
          </p>
        </form>
        {etapa && conferindo && (
          <p role="status">
            {tc(`etapa.${etapa}`)} <progress aria-label={tc(`etapa.${etapa}`)} />
          </p>
        )}

        {/* O resultado mora sempre dentro desta região: assim o leitor de tela anuncia quando ele chega. */}
        <div aria-live="polite">
          {fim && (
            <div className={estilos.bloco} data-campo="resultado" data-confirmado={fim.veredito} data-codigo={fim.codigo ?? ""}>
              {fim.veredito === "sim" && dados && (
                <p className={`${estilos.resultado} ${estilos.sim}`}>
                  {t("confirmado", {
                    comparacao: comparacao(dados.estrito),
                    valor: formatarReais(dados.valorBRL6, locale),
                    data: dados.dataISO ? formatarData(dados.dataISO, locale) : "",
                    motivo: tc(`motivo.${dados.motivo}`),
                  })}
                </p>
              )}
              {fim.veredito === "nao" && (
                <>
                  <p className={`${estilos.resultado} ${estilos.nao}`}>{t("naoConfirmado")}</p>
                  <p>{tc(`falha.${fim.codigo ?? "ERRO_INESPERADO"}`)}</p>
                </>
              )}
              {fim.veredito === "indeterminado" && (
                <>
                  <p className={`${estilos.resultado} ${estilos.neutro}`}>{t("naoConferido")}</p>
                  <p>
                    {tc(`falha.${fim.codigo ?? "ERRO_INESPERADO"}`)} {tc("naoQuerDizerFalso")}
                  </p>
                </>
              )}
              {conferido?.avisos.map((aviso) => (
                <p key={aviso} className={estilos.aviso} data-aviso={aviso}>
                  {tc(`aviso.${aviso}`)}
                </p>
              ))}

              {conferido && (
                <details className={estilos.detalhes}>
                  <summary>{t("comoFunciona.titulo")}</summary>
                  <div>
                    {/* A frase que afirma só aparece quando a conferência confirmou. */}
                    {conferido.veredito === "sim" && dados?.minimo != null && dados.dataISO && (
                      <p data-campo="frase">
                        {t("comoFunciona.frase", {
                          comparacao: comparacao(dados.estrito),
                          cotas: formatarUnidades(dados.estrito ? dados.minimo - 1n : dados.minimo, locale),
                          data: formatarData(dados.dataISO, locale),
                        })}
                      </p>
                    )}
                    {dados?.minimo != null && dados.precoCotaUSD6 != null && dados.cambioBRLporUSD6 != null && dados.dataISO && (
                      <p data-campo="conversao">
                        {t(dados.estrito ? "comoFunciona.conversaoEstrita" : "comoFunciona.conversao", {
                          valor: formatarReais(dados.valorBRL6, locale),
                          // "Mais de": a igualdade é com o piso; o comprovante exige uma unidade acima.
                          cotas: formatarUnidades(dados.estrito ? dados.minimo - 1n : dados.minimo, locale),
                          preco: formatarUnidades(dados.precoCotaUSD6, locale, 6, 2),
                          cambio: formatarUnidades(dados.cambioBRLporUSD6, locale, 6, 2),
                          data: formatarData(dados.dataISO, locale),
                          versao: dados.versaoValor,
                        })}
                      </p>
                    )}
                    {conferido.grupo !== null && (
                      <p data-campo="grupo" data-tamanho={conferido.grupo}>
                        {t("comoFunciona.grupo", { n: conferido.grupo })}
                        {conferido.grupo < 5 && <strong> {t("comoFunciona.grupoPequeno")}</strong>}
                      </p>
                    )}
                    <h3>{t("comoFunciona.checagens")}</h3>
                    <ul className={estilos.lista}>
                      {conferido.resultado.checagens.map((c) => {
                        // Sem conseguir ler o histórico, a repetição não foi conferida: não leva "✓".
                        const estado = c.item === "NULLIFIER" && semRegistro ? "naoLido" : c.ok ? "passou" : "falhou";
                        return (
                          <li key={c.item} data-item={c.item} data-ok={estado === "passou" ? "sim" : estado === "falhou" ? "nao" : "nao-lido"}>
                            <span aria-hidden="true">{estado === "passou" ? "✓" : estado === "falhou" ? "✗" : "?"}</span>{" "}
                            {t(`comoFunciona.item.${c.item}`)} <span className={estilos.soLeitor}>({t(`comoFunciona.${estado}`)})</span>
                            {!c.ok && c.codigo && <span>: {tc(`falha.${c.codigo}`)}</span>}
                          </li>
                        );
                      })}
                    </ul>
                    <p className={estilos.suave}>{t("comoFunciona.tempo", { ms: conferido.ms })}</p>
                    {dados && <p className={estilos.suave}>{t("comoFunciona.auditar", { foto: dados.snapshotId })}</p>}
                  </div>
                </details>
              )}
            </div>
          )}
        </div>
      </section>

      {conferido && conferido.veredito !== "indeterminado" && <NaoMostra />}
    </div>
  );
}
