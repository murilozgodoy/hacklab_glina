"use client";

// Tela de quem pede e confere o comprovante (seções 4.6 e 4.7 do CLAUDE.md, ADR 0025).
// Dono: C (Murilo), sobre a conferência do núcleo (conferirResposta). Sem servidor: o pedido e
// os comprovantes já vistos ficam no navegador de quem verifica (ADR 0012).
// Tela principal sem palavra técnica (seção 4.2); os detalhes ficam em "Como isso funciona?".
//
// Três resultados, nunca dois: confirmado, não confirmado e "não foi possível conferir".
// Consulta que falha não é comprovante falso.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { Aviso, CodigoFalha, Motivo, Pedido, ResultadoConferencia, ValorPublicado } from "@hacklab/nucleo";
import { AtalhosDoPedido, CampoDeCodigo, ConversaoDoPedido, IconeDoResultado, NaoMostra, NaoViu } from "@/components/Comprovante";
import { NoRegistro } from "@/components/NoRegistro";
import estilos from "@/components/comprovante.module.css";
import { armazenamentoLocal, podeGuardarNesteNavegador, ehSemDados, obterDados, type OrigemDosDados } from "@/lib/dados";
import { cotasInteirasDoPedido, extrairCodigo, formatarData, formatarReais, formatarSegundos, formatarUnidades } from "@/lib/formatos";
import { useDemorou, useIsolamento } from "@/lib/isolamento";
import { obterMotor, type EtapaMotor } from "@/lib/motor";
import { ecoDoValor, valorDoPedido } from "./valor";

// Caderneta (02/12): /verificar só confere. O pedido é feito em /pedir, e o ciclo de exemplo vive no
// modo demonstração (TrilhoDemo). O formulário de pedido continua aqui, desligado, para voltar com uma linha.
const PEDIR_AQUI = false;
import { linksDaTela, txDaFotoPublica } from "./registro";
import { EquivalenciaDaMoeda } from "@/components/MoedaDoPedido";
import { textoDoValorDoPedido } from "@/lib/moeda-do-pedido";
import { moedaDoPedidoGuardada, type MoedaDoPedido } from "@hacklab/nucleo/moeda-do-pedido";
import { Palco } from "@/components/Palco";

const MOTIVOS: Motivo[] = ["ALUGUEL", "FINANCIAMENTO", "EMPRESTIMO", "INVESTIDOR_QUALIFICADO", "OUTRO"];
/** Sugestões de valor em reais para cada motivo (seção 4.3). */
const SUGESTOES: Record<Motivo, string[]> = {
  ALUGUEL: ["60000"],
  FINANCIAMENTO: ["60000", "150000"],
  EMPRESTIMO: ["60000", "150000"],
  INVESTIDOR_QUALIFICADO: ["1000000"],
  OUTRO: ["60000"],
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
  | "E_UM_PEDIDO"
  /** Fluxo "pedido de comprovação": o pedido vale 24 horas e aceita um comprovante só. */
  | "PEDIDO_VENCIDO"
  | "PEDIDO_JA_USADO";
/** Falhas que não dizem nada sobre o comprovante: só que não deu para conferir. */
const SEM_VEREDITO: ReadonlySet<string> = new Set(["FONTE_INDISPONIVEL", "PROVA_NAO_CONFERIDA", "ERRO_INESPERADO", "COMPROVANTE_INCOMPLETO"]);
/** Avisos que fazem sentido mesmo quando o comprovante não foi confirmado. */
const AVISOS_SEMPRE: ReadonlySet<Aviso> = new Set<Aviso>(["VALOR_CORRIGIDO_DEPOIS", "VERSAO_ATUAL_INDISPONIVEL"]);

type Veredito = "sim" | "nao" | "indeterminado";
type PedidoFeito = {
  pedido: Pedido;
  codigo: string;
  guardado: boolean;
  dataISO: string | null;
  /** Preço e câmbio usados no pedido; null no último pedido lembrado deste navegador. */
  valor: ValorPublicado | null;
  /** Hash da transação que publicou a raiz da foto do pedido, da foto pública conferida (seção 6.3). */
  txDaFoto?: string | undefined;
};
type Conferido = {
  resultado: ResultadoConferencia;
  veredito: Veredito;
  codigo: FalhaDaTela | null;
  avisos: Aviso[];
  grupo: number | null;
  ms: number;
  /** Hash da transação que publicou a raiz, lido da foto pública já conferida (seção 6.3). */
  txDaFoto?: string | undefined;
  /** Pedido em outra moeda: a que ESTE navegador guardou ao fazer o pedido (nunca a do link de volta). */
  moeda: MoedaDoPedido | null;
};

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

/** Leva a vista até o próximo passo, sem pulo brusco para quem pediu menos movimento. */
function levarAte(seletor: string) {
  requestAnimationFrame(() => {
    const alvo = document.querySelector<HTMLElement>(seletor);
    if (!alvo) return;
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    alvo.scrollIntoView({ behavior: suave ? "smooth" : "auto", block: "start" });
  });
}

export function Verificador({ locale }: { locale: string }) {
  const t = useTranslations("verificar");
  const tc = useTranslations("comprovante");
  const tcomum = useTranslations("comum");
  const isolamento = useIsolamento();
  const pronto = isolamento === "isolado" || isolamento === "sem-isolamento";
  const demorou = useDemorou(pronto);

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
  // O resultado aparece na vista sozinho, inclusive quando chega pelo link do comprovante.
  useEffect(() => {
    if (conferido) levarAte("[data-campo=resultado]");
  }, [conferido]);
  const [falhaDaConferencia, setFalhaDaConferencia] = useState<{ veredito: Veredito; codigo: FalhaDaTela } | null>(null);
  const jaAbriuOLink = useRef(false);
  // Atalho da demonstração: depois de gerar o pedido de exemplo, leva a pessoa ao "fazer as duas partes".
  const [viaAtalho, setViaAtalho] = useState(false);
  const duasPartes = useRef<HTMLAnchorElement>(null);
  const [podeGuardar, setPodeGuardar] = useState(false);
  useEffect(() => setPodeGuardar(podeGuardarNesteNavegador()), []);

  const comparacao = (estrito: boolean) => (estrito ? t("maisDe") : t("pelomenos"));

  // `exemplo` vem do atalho da demonstração: o estado da tela ainda não mudou quando ele chama.
  async function gerarPedido(evento?: FormEvent, exemplo?: { motivo: Motivo; valor: string }) {
    evento?.preventDefault();
    if (!pronto || semDados || gerando) return;
    const motivoUsado = exemplo?.motivo ?? motivo;
    setFalhaDoPedido(null);
    setFeito(null);
    // Sempre lerReais (via valorDoPedido), nunca o eco mostrado na tela.
    const valorBRL6 = valorDoPedido(exemplo?.valor ?? valor, locale);
    if (valorBRL6 === null) {
      setFalhaDoPedido("VALOR_DO_PEDIDO_INVALIDO");
      return;
    }
    if (motivoUsado === "INVESTIDOR_QUALIFICADO" && valorBRL6 < PISO_QUALIFICADO_BRL6) {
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
        pedido = await nucleo.criarPedido({ motivo: motivoUsado, valorBRL6, snapshotId: foto, valor: publicado });
      } catch {
        // O valor digitado já foi conferido acima: o que sobra é o preço publicado estar errado.
        setFalhaDoPedido("VALOR_INVALIDO");
        return;
      }
      const guardado = nucleo.criarRegistroLocal(armazenamentoLocal()).guardarPedido(pedido);
      // Atalho direto para a transação da foto: só da foto pública conferida contra a raiz
      // publicada. Se não der, o atalho cai na lista de eventos do contrato; o pedido não depende disso.
      let txDaFoto: string | undefined;
      if (dados.origem === "rede") {
        try {
          const fotoBaixada = await dados.foto(foto);
          if (await nucleo.conferirFoto(fotoBaixada, await dados.fontes.raizPublicada(foto))) txDaFoto = txDaFotoPublica(fotoBaixada);
        } catch {
          txDaFoto = undefined;
        }
      }
      setFeito({ pedido, codigo: nucleo.codificarPedido(pedido), guardado, dataISO: publicado.dataISO, valor: publicado, txDaFoto });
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
      let julgado = julgar(resultado);
      // Pedido de uso único e com validade: o comprovante já aceito continua aceito; outro, não.
      // Pedido sem validade guardada (feito antes, ou aqui em /verificar) não vence.
      if (julgado.veredito === "sim") {
        const situacao = nucleo.situacaoDoPedido({
          validoAte: registro.validadeDe(pedido.desafio),
          usadoCom: registro.usoDe(pedido.desafio),
          nullifier: resposta.nullifier,
          agoraS: Math.floor(Date.now() / 1000),
        });
        if (situacao === "VENCIDO") julgado = { veredito: "nao", codigo: "PEDIDO_VENCIDO" };
        else if (situacao === "JA_USADO") julgado = { veredito: "nao", codigo: "PEDIDO_JA_USADO" };
        else registro.marcarUsado(pedido.desafio, resposta.nullifier);
      }
      const { veredito, codigo } = julgado;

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
      let txDaFoto: string | undefined;
      if (veredito === "sim" && resultado.dados?.minimo != null) {
        try {
          const id = resultado.dados.snapshotId;
          const fotoBaixada = await dados.foto(id);
          if (await nucleo.conferirFoto(fotoBaixada, await dados.fontes.raizPublicada(id))) {
            grupo = nucleo.grupoDeAnonimato(nucleo.validarFoto(fotoBaixada), resultado.dados.minimo);
            txDaFoto = txDaFotoPublica(fotoBaixada);
          }
        } catch {
          grupo = null;
        }
      }
      const moeda = moedaDoPedidoGuardada(armazenamentoLocal(), pedido.desafio);
      setConferido({ resultado, veredito, codigo, avisos, grupo, ms, txDaFoto, moeda });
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
      if (ultimo !== undefined) setFeito({ pedido: ultimo, codigo: nucleo.codificarPedido(ultimo), guardado: true, dataISO: null, valor: null });
      const doLink = extrairCodigo(window.location.hash);
      if (doLink !== null) {
        setColado(doLink.codigo);
        await conferir(doLink.codigo);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto]);

  function usarAtalho() {
    const exemplo = { motivo: "ALUGUEL" as Motivo, valor: SUGESTOES.ALUGUEL[0]! };
    valorDigitado.current = false;
    setMotivo(exemplo.motivo);
    setValor(exemplo.valor);
    setViaAtalho(true);
    void gerarPedido(undefined, exemplo);
  }

  // Pedido de exemplo pronto: leva a vista e o foco ao "Fazer as duas partes nesta tela".
  useEffect(() => {
    if (!viaAtalho || gerando) return;
    if (feito?.dataISO && duasPartes.current) {
      const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      duasPartes.current.scrollIntoView({ block: "center", behavior: semMovimento ? "auto" : "smooth" });
      duasPartes.current.focus({ preventScroll: true });
    }
    if (feito?.dataISO || falhaDoPedido || semDados) setViaAtalho(false);
  }, [viaAtalho, gerando, feito, falhaDoPedido, semDados]);

  const eco = ecoDoValor(valor, locale);
  const dicaDoPedido = semDados ? null : !pronto ? t("estadoPreparando") : valor.trim() === "" ? t("dica.valorVazio") : null;
  const dicaDaConferencia = semDados ? null : !pronto ? t("estadoPreparando") : colado.trim() === "" ? t("dica.colarVazio") : null;
  const marca = (pedaco: ReactNode) => <span className={estilos.glifo}>{pedaco}</span>;

  const linkDoPedido = feito && typeof window !== "undefined" ? `${window.location.origin}/${locale}/provar#${feito.codigo}` : "";
  const dados = conferido?.resultado.dados ?? null;
  // Cada dado mostrado leva à sua fonte no registro público (só com dados da rede): o do pedido
  // feito aqui e o do resultado da conferência.
  const registroDoPedido = linksDaTela(origem, feito?.pedido.snapshotId, feito?.txDaFoto);
  const registro = linksDaTela(origem, dados?.snapshotId, conferido?.txDaFoto);
  const fim = conferido ? { veredito: conferido.veredito, codigo: conferido.codigo } : falhaDaConferencia;
  const semRegistro = conferido?.resultado.avisos.includes("REGISTRO_INDISPONIVEL") ?? false;

  return (
    <div className={estilos.bloco}>
      <Palco pose="comparando">
        <h1>{t("titulo")}</h1>
        <p>{t("explicacao")}</p>
      </Palco>
      {/* Linha de estado com a mesma altura antes e depois de pronta: a página não pula. */}
      {semDados ? (
        <p role="alert" className="caixa-aviso" data-campo="sem-dados">
          <span>{tc("semDados")}</span>
        </p>
      ) : (
        <p role="status" className={pronto ? "so-leitor" : "carregando"}>
          {pronto ? t("estadoPronto") : t("estadoPreparando")}
        </p>
      )}
      {!pronto && !semDados && demorou && (
        <div className="caixa-aviso" role="alert" data-campo="demorou">
          <p>{tcomum("demorou")}</p>
          <p>
            <button type="button" className="botao botao-secundario" onClick={() => location.reload()}>
              {tcomum("recarregar")}
            </button>
          </p>
        </div>
      )}
      {origem === "desenvolvimento" && (
        <p className="caixa-aviso">
          <span>{tc("dadosDeDesenvolvimento")}</span>
        </p>
      )}
      {isolamento === "sem-isolamento" && (
        <p className="caixa-aviso">
          <span>{tc("semIsolamento")}</span>
        </p>
      )}

      {/* Sem onde guardar o pedido, o "fazer as duas partes" não é oferecido: o atalho também não. */}
      {PEDIR_AQUI && !semDados && podeGuardar && (
        <section className={estilos.atalho} aria-labelledby="atalho">
          <h2 id="atalho">{t("atalho.titulo")}</h2>
          <p>{t("atalho.texto")}</p>
          <button type="button" className="botao botao-secundario" disabled={!pronto || gerando} onClick={usarAtalho}>
            {t("atalho.botao")}
          </button>
        </section>
      )}

      {PEDIR_AQUI && (
      <section className="cartao" aria-labelledby="passo-1">
        <form className={estilos.bloco} onSubmit={gerarPedido} noValidate>
          <h2 id="passo-1">{t("passo1")}</h2>
          <fieldset className={estilos.opcoes}>
            <legend>{t("motivo")}</legend>
            {MOTIVOS.map((m) => (
              <label key={m} className="escolha">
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
            <div className={estilos.reais}>
              <span className={estilos.prefixo} aria-hidden="true">
                {t("prefixoReais")}
              </span>
              <input
                id="valor"
                inputMode="decimal"
                autoComplete="off"
                aria-describedby="valor-eco"
                value={valor}
                onChange={(evento) => {
                  valorDigitado.current = true;
                  setValor(evento.target.value);
                }}
              />
            </div>
            {/* Eco do que vai no pedido, com ponto de milhar. O campo não é reescrito enquanto a pessoa digita. */}
            <p id="valor-eco" className={estilos.eco} data-campo="valor-eco">
              {eco.tipo === "ok" && t("valorLido", { valor: eco.texto })}
              {eco.tipo === "ilegivel" && t("valorIlegivel")}
            </p>
            <p className={estilos.linha}>
              <span className={estilos.suave}>{t("sugestoes")}</span>
              {SUGESTOES[motivo].map((s) => (
                <button
                  key={s}
                  type="button"
                  className="escolha"
                  aria-pressed={eco.tipo === "ok" && eco.valorBRL6 === BigInt(s) * 1_000_000n}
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
          <p className={estilos.acao}>
            <button
              type="submit"
              className="botao botao-primario"
              disabled={!pronto || semDados || gerando || valor.trim() === ""}
              aria-describedby={dicaDoPedido ? "dica-pedido" : undefined}
            >
              {gerando ? t("gerando") : t("gerarPedido")}
            </button>
          </p>
          {dicaDoPedido && (
            <p id="dica-pedido" className={estilos.dica}>
              {dicaDoPedido}
            </p>
          )}
          {falhaDoPedido && (
            <p role="alert" className="caixa-aviso caixa-aviso-erro" data-campo="falha-do-pedido" data-codigo={falhaDoPedido}>
              <span>{tc(`falha.${falhaDoPedido}`)}</span>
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
            {feito.valor && feito.dataISO && (
              <ConversaoDoPedido
                valorBRL6={BigInt(feito.pedido.valorBRL6)}
                minimo={BigInt(feito.pedido.minimo)}
                estrito={feito.pedido.motivo === "INVESTIDOR_QUALIFICADO"}
                precoCotaUSD6={BigInt(feito.valor.precoCotaUSD6)}
                cambioBRLporUSD6={BigInt(feito.valor.cambioBRLporUSD6)}
                dataISO={feito.dataISO}
                locale={locale}
              />
            )}
            <AtalhosDoPedido foto={registroDoPedido?.foto} preco={registroDoPedido?.preco} />
            <p>{t("enviar")}</p>
            <CampoDeCodigo id="link-do-pedido" rotulo={t("linkDoPedido")} valor={linkDoPedido} />
            {feito.guardado ? (
              <>
                {/* <a> comum: a página de destino precisa carregar o documento de novo (ADR 0011). */}
                <p>
                  <a ref={duasPartes} className="botao botao-secundario" href={linkDoPedido} data-campo="duas-partes">
                    {t("duasPartes")}
                  </a>
                </p>
                <p className={estilos.suave}>{t("duasPartesExplicacao")}</p>
              </>
            ) : (
              // Sem onde guardar o pedido, sair desta aba perderia o pedido: o botão não é oferecido.
              <p className="caixa-aviso" data-campo="nao-guardou">
                <span>{t("naoGuardou")}</span>
              </p>
            )}
          </div>
        )}
      </section>
      )}

      {!fim && (
      <section className="cartao" aria-labelledby="passo-2">
        <form
          className={estilos.bloco}
          onSubmit={(evento) => {
            evento.preventDefault();
            if (pronto && !semDados && !conferindo && colado.trim() !== "") void conferir(colado);
          }}
        >
          <h2 id="passo-2">{PEDIR_AQUI ? t("passo2") : t("conferirTitulo")}</h2>
          <div className={estilos.campo}>
            <label htmlFor="colado">{t("colar")}</label>
            <textarea id="colado" className={`${estilos.texto} ${estilos.codigo}`} value={colado} onChange={(evento) => setColado(evento.target.value)} />
          </div>
          <p className={estilos.acao}>
            <button
              type="submit"
              className="botao botao-primario"
              disabled={!pronto || semDados || conferindo || colado.trim() === ""}
              aria-describedby={dicaDaConferencia ? "dica-conferencia" : undefined}
            >
              {conferindo ? t("conferindo") : t("conferir")}
            </button>
          </p>
          {dicaDaConferencia && (
            <p id="dica-conferencia" className={estilos.dica}>
              {dicaDaConferencia}
            </p>
          )}
        </form>
        {etapa && conferindo && (
          <div className="progresso" role="status">
            <p id="etapa-conferir">{tc(`etapa.${etapa}`)}</p>
            <progress aria-labelledby="etapa-conferir" />
          </div>
        )}
      </section>
      )}

      {/* O resultado mora sempre dentro desta região: assim o leitor de tela anuncia quando ele chega. */}
      <div aria-live="polite">
        {fim && (
          <div className={estilos.bloco} data-campo="resultado" data-confirmado={fim.veredito} data-codigo={fim.codigo ?? ""}>
            {/* Certidão: o resultado em destaque, com o carimbo da data e do motivo. */}
            <div className={estilos.certidao} data-veredito={fim.veredito}>
              <div className={estilos.cabeca}>
                <IconeDoResultado veredito={fim.veredito} />
                {fim.veredito === "sim" && (
                  <span className="selo" data-selo="COMPROVADO">
                    {t("certidao.seloSim")}
                  </span>
                )}
                {fim.veredito === "nao" && (
                  <span className="selo" data-selo="NAO_CONFIRMADO">
                    {t("certidao.seloNao")}
                  </span>
                )}
                {fim.veredito === "indeterminado" && (
                  <span className="selo" data-selo="PENDENTE">
                    {t("certidao.seloPendente")}
                  </span>
                )}
                {fim.veredito === "sim" && dados && (
                  // Lina do kit oficial, nas proporções originais (2:3). Enfeite: o leitor de tela pula.
                  <img className={estilos.lina} src="/lina/lina-ola.webp" width={56} height={84} alt="" />
                )}
              </div>
              {/* A frase é o primeiro parágrafo do resultado (roteiros de navegador e leitor de tela). */}
              {fim.veredito === "sim" && dados && (
                <p className={estilos.frase}>
                  {t.rich("confirmado", {
                    marca,
                    comparacao: comparacao(dados.estrito),
                    valor: textoDoValorDoPedido(dados.valorBRL6, conferido?.moeda, locale),
                    data: dados.dataISO ? formatarData(dados.dataISO, locale) : "",
                    motivo: tc(`motivo.${dados.motivo}`),
                  })}
                </p>
              )}
              {fim.veredito === "sim" && dados && <EquivalenciaDaMoeda valorBRL6={dados.valorBRL6} moeda={conferido?.moeda} locale={locale} />}
              {fim.veredito === "nao" && (
                <>
                  <p className={estilos.frase}>{t.rich("naoConfirmado", { marca })}</p>
                  <p className={estilos.explicacaoDoResultado}>{tc(`falha.${fim.codigo ?? "ERRO_INESPERADO"}`)}</p>
                </>
              )}
              {fim.veredito === "indeterminado" && (
                <>
                  <p className={estilos.frase}>{t("naoConferido")}</p>
                  <p className={estilos.explicacaoDoResultado}>
                    {tc(`falha.${fim.codigo ?? "ERRO_INESPERADO"}`)} {tc("naoQuerDizerFalso")}
                  </p>
                </>
              )}
              {/* "O que quem pediu não viu" só faz sentido quando houve algo a não ver: o confirmado. */}
              {fim.veredito === "sim" && <NaoViu />}
            </div>

            {conferido?.avisos.map((aviso) => (
              <p key={aviso} className="caixa-aviso" data-aviso={aviso}>
                <span>{tc(`aviso.${aviso}`)}</span>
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
                        cotas: cotasInteirasDoPedido(dados.minimo, dados.estrito, locale),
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
                      })}{" "}
                      <NoRegistro compacto href={registro?.preco} rotulo={tc("noRegistro.precoCambio", { versao: dados.versaoValor })} />
                    </p>
                  )}
                  {conferido.grupo !== null && (
                    <p data-campo="grupo" data-tamanho={conferido.grupo}>
                      {t("comoFunciona.grupo", { n: conferido.grupo })}
                      {conferido.grupo < 5 && <strong> {t("comoFunciona.grupoPequeno")}</strong>}
                      {/* A foto pública é do próprio site, não do explorador: link comum. */}
                      {registro && (
                        <>
                          {" "}
                          <a href={registro.arquivoDaFoto} target="_blank" rel="noopener noreferrer" data-link="foto-do-grupo">
                            {t("comoFunciona.verFoto")}
                            <span className={estilos.soLeitor}> {t("registro.novaAba")}</span>
                          </a>
                        </>
                      )}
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
                  <p className={estilos.suave}>{t("comoFunciona.tempo", { tempo: formatarSegundos(conferido.ms, locale) })}</p>
                  {/* <a href> comum: a página /auditar também é isolada (ADR 0011). */}
                  <p>
                    <a href={`/${locale}/auditar`} data-link="auditar">
                      {t("comoFunciona.auditar")}
                    </a>
                  </p>
                  {registro && dados && (
                    <section data-campo="registro-publico" aria-labelledby="registro-publico-titulo">
                      <h3 id="registro-publico-titulo">{t("registro.titulo")}</h3>
                      <p className={estilos.suave}>{t("registro.explicacao")}</p>
                      <ul className={estilos.lista}>
                        {/* O mesmo atalho de toda a tela (ícone da lupa com ✓), com o texto longo que quebra a linha. */}
                        <li data-link="foto">
                          <NoRegistro
                            href={registro.foto}
                            rotulo={t("registro.foto", { foto: dados.snapshotId, data: dados.dataISO ? formatarData(dados.dataISO, locale) : "" })}
                            className={estilos.registroLongo}
                          />
                        </li>
                        <li data-link="preco">
                          <NoRegistro href={registro.preco} rotulo={t("registro.preco")} className={estilos.registroLongo} />
                        </li>
                        <li data-link="codigo">
                          <NoRegistro href={registro.codigo} rotulo={t("registro.codigo")} className={estilos.registroLongo} />
                        </li>
                        <li>
                          <a href={registro.arquivoDaFoto} download data-link="arquivo">
                            {t("registro.arquivo")}
                          </a>
                        </li>
                      </ul>
                    </section>
                  )}
                </div>
              </details>
            )}
          </div>
        )}
      </div>

      {conferido && conferido.veredito !== "indeterminado" && <NaoMostra />}
      {/* Com o resultado na tela, o campo de colar sai; para conferir outro, a página volta limpa. */}
      {fim && (
        <p>
          <a href={`/${locale}/verificar`}>{tcomum("conferirOutro")}</a>
        </p>
      )}
      {/* O pedido mora em /pedir. <a> comum (ADR 0011). */}
      {!PEDIR_AQUI && !conferido && (
        <p className={estilos.suave}>
          {t("pedirAqui")} <a href={`/${locale}/pedir`}>{t("pedirAquiLink")}</a>
        </p>
      )}
    </div>
  );
}
