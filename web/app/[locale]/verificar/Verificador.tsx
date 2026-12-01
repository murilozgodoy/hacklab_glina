"use client";

// Tela de quem pede e confere o comprovante (seções 4.6 e 4.7 do CLAUDE.md, ADR 0025).
// Dono: C (Murilo), sobre a conferência do núcleo (conferirResposta). Sem servidor: o pedido e
// os comprovantes já vistos ficam no navegador de quem verifica (ADR 0012).
// Tela principal sem palavra técnica (seção 4.2); os detalhes ficam em "Como isso funciona?".
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { CodigoFalha, Motivo, Pedido, ResultadoConferencia } from "@hacklab/nucleo";
import { CampoDeCodigo, NaoMostra } from "@/components/Comprovante";
import estilos from "@/components/comprovante.module.css";
import { armazenamentoLocal, ehSemDados, obterDados, type OrigemDosDados } from "@/lib/dados";
import { extrairCodigo, formatarData, formatarReais, formatarUnidades } from "@/lib/formatos";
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

/** Falhas que a tela acusa antes de chegar à conferência do núcleo. */
type FalhaDaTela = CodigoFalha | "SEM_PEDIDO" | "SEM_FOTO" | "VALOR_DO_PEDIDO_INVALIDO";

type PedidoFeito = { pedido: Pedido; codigo: string; guardado: boolean; dataISO: string };
type Conferido = { resultado: ResultadoConferencia; grupo: number | null; ms: number };

export function Verificador({ locale }: { locale: string }) {
  const t = useTranslations("verificar");
  const tc = useTranslations("comprovante");
  const isolamento = useIsolamento();
  const pronto = isolamento === "isolado" || isolamento === "sem-isolamento";

  const [origem, setOrigem] = useState<OrigemDosDados | null>(null);
  // Produção sem contratos publicados: a tela diz isso e não oferece nada (nunca dado fictício).
  const [semDados, setSemDados] = useState(false);
  useEffect(() => {
    if (!pronto) return;
    obterDados().then(
      (dados) => setOrigem(dados.origem),
      (erro) => setSemDados(ehSemDados(erro)),
    );
  }, [pronto]);
  const [motivo, setMotivo] = useState<Motivo>("ALUGUEL");
  const [reais, setReais] = useState("60000");
  const [gerando, setGerando] = useState(false);
  const [feito, setFeito] = useState<PedidoFeito | null>(null);
  const [falhaDoPedido, setFalhaDoPedido] = useState<FalhaDaTela | null>(null);

  const [colado, setColado] = useState("");
  const [etapa, setEtapa] = useState<EtapaMotor | null>(null);
  const [conferindo, setConferindo] = useState(false);
  const [conferido, setConferido] = useState<Conferido | null>(null);
  const [falhaDaConferencia, setFalhaDaConferencia] = useState<FalhaDaTela | null>(null);
  const jaAbriuOLink = useRef(false);

  const comparacao = (estrito: boolean) => (estrito ? t("maisDe") : t("pelomenos"));

  async function gerarPedido() {
    setFalhaDoPedido(null);
    setFeito(null);
    if (!/^[1-9]\d{0,11}$/.test(reais.trim())) {
      setFalhaDoPedido("VALOR_DO_PEDIDO_INVALIDO");
      return;
    }
    setGerando(true);
    try {
      const nucleo = await import("@hacklab/nucleo");
      const dados = await obterDados();
      setOrigem(dados.origem);
      // Consulta que falha lança erro; "não existe" vem como null. São mensagens diferentes.
      const foto = await dados.fotoAtual();
      if (foto === null) {
        setFalhaDoPedido("SEM_FOTO");
        return;
      }
      const versao = await dados.fontes.versaoAtual(foto);
      const valor = versao === null ? null : await dados.fontes.valor(foto, versao);
      if (valor === null) {
        setFalhaDoPedido("VALOR_AUSENTE");
        return;
      }
      const pedido = await nucleo.criarPedido({
        motivo,
        valorBRL6: BigInt(reais.trim()) * 1_000_000n,
        snapshotId: foto,
        valor,
      });
      const guardado = nucleo.criarRegistroLocal(armazenamentoLocal()).guardarPedido(pedido);
      setFeito({ pedido, codigo: nucleo.codificarPedido(pedido), guardado, dataISO: valor.dataISO });
    } catch (erro) {
      const nome = (erro as { name?: unknown })?.name;
      setFalhaDoPedido(nome === "ErroConversao" || nome === "ErroDeFormato" ? "VALOR_DO_PEDIDO_INVALIDO" : "FONTE_INDISPONIVEL");
    } finally {
      setGerando(false);
    }
  }

  async function conferir(texto: string) {
    setFalhaDaConferencia(null);
    setConferido(null);
    setConferindo(true);
    try {
      const nucleo = await import("@hacklab/nucleo");
      const dados = await obterDados();
      setOrigem(dados.origem);

      let resposta;
      try {
        resposta = nucleo.decodificarResposta(extrairCodigo(texto));
      } catch {
        setFalhaDaConferencia("RESPOSTA_MALFORMADA");
        return;
      }

      // O pedido é o que ESTE navegador guardou; se não deixaram guardar, vale o desta aba.
      const registro = nucleo.criarRegistroLocal(armazenamentoLocal());
      const daAba = feito?.pedido.desafio.toLowerCase() === resposta.desafio.toLowerCase() ? feito.pedido : null;
      const pedido = registro.pedidoDoDesafio(resposta.desafio) ?? daAba;
      if (pedido === null) {
        setFalhaDaConferencia("SEM_PEDIDO");
        return;
      }

      const inicio = performance.now();
      const motor = await obterMotor({ aoProgredir: setEtapa });
      const resultado = await nucleo.conferirResposta({ pedido, resposta, motor, fontes: dados.fontes, nullifiers: registro });
      const ms = Math.round(performance.now() - inicio);

      // Tamanho do grupo de anonimato: quantos cadeados tinham aquele mínimo na foto.
      let grupo: number | null = null;
      if (resultado.dados?.minimo != null) {
        try {
          grupo = nucleo.grupoDeAnonimato(nucleo.validarFoto(await dados.foto(resultado.dados.snapshotId)), resultado.dados.minimo);
        } catch {
          grupo = null;
        }
      }
      setConferido({ resultado, grupo, ms });
    } catch {
      setFalhaDaConferencia("ERRO_INESPERADO");
    } finally {
      setConferindo(false);
      setEtapa(null);
    }
  }

  // Quem recebe o link de volta abre a página já com o comprovante depois do "#": confere sozinho.
  useEffect(() => {
    if (!pronto || jaAbriuOLink.current) return;
    jaAbriuOLink.current = true;
    const doLink = extrairCodigo(window.location.hash);
    if (doLink !== "") {
      setColado(doLink);
      void conferir(doLink);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto]);

  const linkDoPedido = feito && typeof window !== "undefined" ? `${window.location.origin}/${locale}/provar#${feito.codigo}` : "";
  const dados = conferido?.resultado.dados ?? null;
  const primeiraFalha = conferido?.resultado.checagens.find((c) => !c.ok)?.codigo ?? null;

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
        <div className={estilos.bloco}>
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
                    setReais(SUGESTOES[m][0]!);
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
              inputMode="numeric"
              autoComplete="off"
              value={reais}
              onChange={(evento) => setReais(evento.target.value.replace(/\D/g, ""))}
            />
            <p className={estilos.linha}>
              <span className={estilos.suave}>{t("sugestoes")}</span>
              {SUGESTOES[motivo].map((s) => (
                <button key={s} type="button" className="botao botao-secundario" onClick={() => setReais(s)}>
                  {formatarReais(BigInt(s) * 1_000_000n, locale)}
                </button>
              ))}
            </p>
          </div>
          <p>
            <button type="button" className="botao botao-primario" disabled={!pronto || semDados || gerando} onClick={gerarPedido}>
              {gerando ? t("gerando") : t("gerarPedido")}
            </button>
          </p>
          {falhaDoPedido && (
            <p role="alert" className={estilos.aviso} data-campo="falha-do-pedido" data-codigo={falhaDoPedido}>
              {tc(`falha.${falhaDoPedido}`)}
            </p>
          )}

          {feito && (
            <div className={estilos.bloco} data-campo="pedido">
              <h3>{t("pedidoPronto")}</h3>
              <p>
                {t("resumoPedido", {
                  comparacao: comparacao(feito.pedido.motivo === "INVESTIDOR_QUALIFICADO"),
                  valor: formatarReais(BigInt(feito.pedido.valorBRL6), locale),
                  data: formatarData(feito.dataISO, locale),
                  motivo: tc(`motivo.${feito.pedido.motivo}`),
                })}
              </p>
              <p>{t("enviar")}</p>
              <CampoDeCodigo id="link-do-pedido" rotulo={t("linkDoPedido")} valor={linkDoPedido} />
              {!feito.guardado && <p className={estilos.aviso}>{t("naoGuardou")}</p>}
              {/* <a> comum: a página de destino precisa carregar o documento de novo (ADR 0011). */}
              <p>
                <a className="botao botao-secundario" href={linkDoPedido} data-campo="duas-partes">
                  {t("duasPartes")}
                </a>
              </p>
              <p className={estilos.suave}>{t("duasPartesExplicacao")}</p>
            </div>
          )}
        </div>
      </section>

      <section className="cartao" aria-labelledby="passo-2">
        <div className={estilos.bloco}>
          <h2 id="passo-2">{t("passo2")}</h2>
          <div className={estilos.campo}>
            <label htmlFor="colado">{t("colar")}</label>
            <textarea
              id="colado"
              className={`${estilos.texto} ${estilos.codigo}`}
              value={colado}
              onChange={(evento) => setColado(evento.target.value)}
            />
          </div>
          <p>
            <button
              type="button"
              className="botao botao-primario"
              disabled={!pronto || semDados || conferindo || colado.trim() === ""}
              onClick={() => conferir(colado)}
            >
              {conferindo ? t("conferindo") : t("conferir")}
            </button>
          </p>
          {etapa && conferindo && (
            <p role="status">
              {tc(`etapa.${etapa}`)} <progress aria-label={tc(`etapa.${etapa}`)} />
            </p>
          )}
          {falhaDaConferencia && (
            <div data-campo="resultado" data-confirmado="nao" data-codigo={falhaDaConferencia}>
              <p role="alert" className={`${estilos.resultado} ${estilos.nao}`}>
                {t("naoConfirmado")}
              </p>
              <p>{tc(`falha.${falhaDaConferencia}`)}</p>
            </div>
          )}

          {conferido && (
            <div className={estilos.bloco} data-campo="resultado" data-confirmado={conferido.resultado.confirmado ? "sim" : "nao"}>
              {conferido.resultado.confirmado && dados ? (
                <p role="status" className={`${estilos.resultado} ${estilos.sim}`}>
                  {t("confirmado", {
                    comparacao: comparacao(dados.estrito),
                    valor: formatarReais(dados.valorBRL6, locale),
                    data: dados.dataISO ? formatarData(dados.dataISO, locale) : "",
                    motivo: tc(`motivo.${dados.motivo}`),
                  })}
                </p>
              ) : (
                <>
                  <p role="alert" className={`${estilos.resultado} ${estilos.nao}`}>
                    {t("naoConfirmado")}
                  </p>
                  <p data-codigo={primeiraFalha ?? "ERRO_INESPERADO"}>{tc(`falha.${primeiraFalha ?? "ERRO_INESPERADO"}`)}</p>
                </>
              )}
              {conferido.resultado.avisos.map((aviso) => (
                <p key={aviso} className={estilos.aviso} data-aviso={aviso}>
                  {tc(`aviso.${aviso}`)}
                </p>
              ))}

              <details className={estilos.detalhes}>
                <summary>{t("comoFunciona.titulo")}</summary>
                <div>
                  {dados?.minimo != null && dados.dataISO && (
                    <p>
                      {t("comoFunciona.frase", {
                        comparacao: comparacao(dados.estrito),
                        cotas: formatarUnidades(dados.estrito ? dados.minimo - 1n : dados.minimo, locale),
                        data: formatarData(dados.dataISO, locale),
                      })}
                    </p>
                  )}
                  {dados?.minimo != null && dados.precoCotaUSD6 != null && dados.cambioBRLporUSD6 != null && dados.dataISO && (
                    <p>
                      {t("comoFunciona.conversao", {
                        valor: formatarReais(dados.valorBRL6, locale),
                        cotas: formatarUnidades(dados.minimo, locale),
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
                    {conferido.resultado.checagens.map((c) => (
                      <li key={c.item} data-item={c.item} data-ok={c.ok ? "sim" : "nao"}>
                        {c.ok ? "✓" : "✗"} {t(`comoFunciona.item.${c.item}`)}
                        {!c.ok && c.codigo ? `: ${tc(`falha.${c.codigo}`)}` : ""}
                      </li>
                    ))}
                  </ul>
                  <p className={estilos.suave}>{t("comoFunciona.tempo", { ms: conferido.ms })}</p>
                  {dados && <p className={estilos.suave}>{t("comoFunciona.auditar", { foto: dados.snapshotId })}</p>}
                </div>
              </details>
            </div>
          )}
        </div>
      </section>

      {(conferido || falhaDaConferencia) && <NaoMostra />}
    </div>
  );
}
