"use client";

// Tela de quem comprova (seções 4.4 a 4.7 do CLAUDE.md, ADR 0025). Dono: C (Murilo), sobre o
// núcleo (conferirPedido, prepararEntrada) e o motor do navegador (lib/motor.ts).
// Tudo acontece no aparelho: a foto pública é baixada inteira e a linha da pessoa é achada aqui.
// Nenhum pedido ao servidor leva carteira, impressão ou saldo (seção 5.2).
// Tela principal sem palavra técnica (seção 4.2).
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { CodigoFalha, Contato, DadosDaConferencia, Motivo, Pedido } from "@hacklab/nucleo";
import { valorDoPedido } from "../verificar/valor";
import { AtalhosDoPedido, CampoDeCodigo, ConversaoDoPedido, NaoMostra } from "@/components/Comprovante";
import { NoRegistro } from "@/components/NoRegistro";
import estilos from "@/components/comprovante.module.css";
import { armazenamentoLocal, ehSemDados, podeGuardarNesteNavegador, obterDados, type Exemplo, type OrigemDosDados } from "@/lib/dados";
import { extrairCodigo, formatarData, formatarReais, formatarSegundos, idiomaIntl } from "@/lib/formatos";
import { useDemorou, useIsolamento } from "@/lib/isolamento";
import { obterMotor, type EtapaMotor } from "@/lib/motor";
import { linksDaTela, txDaFotoPublica } from "../verificar/registro";
import { Palco } from "@/components/Palco";
import { CampoMoeda, EquivalenciaDaMoeda } from "@/components/MoedaDoPedido";
import { prepararValorDoPedido, textoDoValorDoPedido, textoNaMoeda } from "@/lib/moeda-do-pedido";
import { guardarMoedaDoPedido, moedaDoPedidoGuardada, type MoedaDoPedido } from "@hacklab/nucleo/moeda-do-pedido";
import type { Moeda } from "@hacklab/nucleo/cambio";

type FalhaDaTela = CodigoFalha | "FOTO_NAO_CONFERE" | "E_UM_COMPROVANTE" | "SEM_FOTO" | "SEM_CAMBIO";
type Situacao = "FOTO_DE_OUTRA_DATA" | "CADEADO_FORA_DA_FOTO" | "SALDO_INSUFICIENTE";
/** `moeda`: pedido feito em outra moeda (do link, ou guardado neste navegador); só para mostrar. */
type PedidoAberto = { pedido: Pedido; dados: DadosDaConferencia; moeda: MoedaDoPedido | null };
// Rótulos do dev-foto e do script de setup. Rótulo desconhecido vira "carteira de exemplo".
const ROTULOS_CONHECIDOS = ["passa-60-mil", "nao-passa", "passa-1-milhao", "aportes", "bloqueio", "atencao", "zerada", "acima-de-1-milhao"];
/** R$ 60.000,00 com 6 casas (seção 4.5): o pedido de exemplo de aluguel. */
const VALOR_DE_EXEMPLO_BRL6 = 60_000_000_000n;
const encurtar = (endereco: string) => `${endereco.slice(0, 6)}…${endereco.slice(-4)}`;

// O que esta aba lembra, só no navegador (sessionStorage), nunca no servidor:
// - a carteira escolhida no extrato, para continuar escolhida se a pessoa sair e voltar;
// - o comprovante já gerado para cada pedido, para não se perder ao trocar o idioma.
const CHAVE_CARTEIRA = "glina-d5.carteira-do-extrato";
const CHAVE_GERADOS = "glina-d5.comprovantes-desta-aba";
function daSessao(chave: string): string | null {
  try {
    return window.sessionStorage.getItem(chave);
  } catch {
    return null;
  }
}
function naSessao(chave: string, valor: string): void {
  try {
    window.sessionStorage.setItem(chave, valor);
  } catch {
    // sem armazenamento: só não fica lembrado
  }
}
function carteiraGuardada(): string | null {
  const guardada = daSessao(CHAVE_CARTEIRA);
  return guardada !== null && /^0x[0-9a-f]{40}$/.test(guardada) ? guardada : null;
}
function comprovanteGuardado(desafio: string): string | null {
  try {
    const lido = JSON.parse(daSessao(CHAVE_GERADOS) ?? "{}") as Record<string, unknown>;
    const codigo = lido[desafio.toLowerCase()];
    return typeof codigo === "string" ? codigo : null;
  } catch {
    return null;
  }
}
function guardarComprovante(desafio: string, codigo: string): void {
  // Um por vez: o comprovante tem quase 20 mil caracteres.
  naSessao(CHAVE_GERADOS, JSON.stringify({ [desafio.toLowerCase()]: codigo }));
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

export function Provador({ locale }: { locale: string }) {
  const t = useTranslations("provar");
  const tc = useTranslations("comprovante");
  const tcomum = useTranslations("comum");
  const tm = useTranslations("comum");
  const isolamento = useIsolamento();
  const pronto = isolamento === "isolado" || isolamento === "sem-isolamento";
  const demorou = useDemorou(pronto);

  const [origem, setOrigem] = useState<OrigemDosDados | null>(null);
  // Produção sem contratos publicados: a tela diz isso e não oferece nada (nunca dado fictício).
  const [semDados, setSemDados] = useState(false);
  const [colado, setColado] = useState("");
  const [abrindo, setAbrindo] = useState(false);
  const [aberto, setAberto] = useState<PedidoAberto | null>(null);
  const [falha, setFalha] = useState<FalhaDaTela | null>(null);
  const [exemplos, setExemplos] = useState<Exemplo[] | null>(null);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  // A carteira que veio do extrato não está entre as de exemplo: a tela diz, em vez de trocar calada.
  const [carteiraSemExemplo, setCarteiraSemExemplo] = useState(false);
  // Quantas carteiras tinham pelo menos o valor pedido: a pessoa vê antes de gerar.
  const [grupo, setGrupo] = useState<number | null>(null);
  // Transação que gravou a foto do pedido, lida da foto pública já conferida (seção 6.3): o atalho
  // "conferir a data no registro público" cai direto nela. Sem isso, cai na lista de eventos.
  const [txDaFoto, setTxDaFoto] = useState<string | undefined>(undefined);
  // Pedidos feitos neste mesmo navegador (modo demonstração): poupam o colar.
  const [pedidosDaqui, setPedidosDaqui] = useState<{ pedido: Pedido; codigo: string }[]>([]);
  // Atalho da demonstração: um pedido de exemplo (aluguel, R$ 60 mil) feito aqui mesmo, com um toque.
  const [simulando, setSimulando] = useState(false);
  // Comprovante sem pedido (02/12): a própria pessoa escolhe o motivo e o valor mínimo.
  const [motivoProprio, setMotivoProprio] = useState<Motivo>("ALUGUEL");
  const [valorProprio, setValorProprio] = useState("60000");
  const [moedaPropria, setMoedaPropria] = useState<Moeda>("BRL");
  const [podeGuardar, setPodeGuardar] = useState(false);
  useEffect(() => setPodeGuardar(podeGuardarNesteNavegador()), []);

  const [etapa, setEtapa] = useState<EtapaMotor | null>(null);
  const [gerando, setGerando] = useState(false);
  const [situacao, setSituacao] = useState<Situacao | null>(null);
  // codigoLink: o mesmo comprovante só com letras maiúsculas e algarismos (r2), para o link de volta.
  const [feito, setFeito] = useState<{ codigo: string; codigoLink: string; ms: number | null } | null>(null);
  // Do link do pedido (fluxo "pedido de comprovação"): até quando vale e para onde mandar a resposta.
  // O contato só existe no fragmento (#) do link: não é guardado nem enviado a servidor.
  const extrasDoLink = useRef<{ codigo: string; validoAte: number | null; contato: Contato | null; moeda: MoedaDoPedido | null } | null>(null);
  const [extrasDoPedido, setExtrasDoPedido] = useState<{ validoAte: number | null; contato: Contato | null } | null>(null);
  const [vencidoEm, setVencidoEm] = useState<number | null>(null);
  const jaAbriuOLink = useRef(false);
  // A foto do pedido, já baixada e conferida contra a raiz publicada quando o pedido foi aberto.
  // O "Gerar" usa esta cópia e o motor já carregado: depois de aberto o pedido, o comprovante sai
  // mesmo com a rede desligada. É a prova prática de que nada da pessoa sai do aparelho.
  const fotoConferida = useRef<{ snapshotId: number; foto: unknown; raiz: bigint } | null>(null);
  const [tudoNoAparelho, setTudoNoAparelho] = useState(false);
  // Vindo do extrato (/cota), o link traz "#carteira=0x...": fica depois do "#", que não vai
  // para o servidor, e serve só para já deixar escolhida a carteira de exemplo.
  const carteiraDoLink = useRef<string | null>(null);

  const comparacao = (estrito: boolean) => (estrito ? t("maisDe") : t("pelomenos"));

  // Cada passo novo aparece na vista sozinho: a pessoa não precisa procurar onde continuar.
  useEffect(() => {
    if (aberto) levarAte("[data-campo=pedido]");
  }, [aberto]);
  useEffect(() => {
    if (feito && feito.ms !== null) levarAte("[data-campo=comprovante]");
  }, [feito]);

  async function abrirPedido(texto: string) {
    if (semDados || abrindo) return;
    setFalha(null);
    setAberto(null);
    setFeito(null);
    setSituacao(null);
    setGrupo(null);
    setVencidoEm(null);
    setExtrasDoPedido(null);
    setTxDaFoto(undefined);
    fotoConferida.current = null;
    setTudoNoAparelho(false);
    const achado = extrairCodigo(texto);
    if (achado === null) {
      setFalha("PEDIDO_MALFORMADO");
      return;
    }
    if (achado.tipo === "RESPOSTA") {
      setFalha("E_UM_COMPROVANTE");
      return;
    }
    setAbrindo(true);
    try {
      const nucleo = await import("@hacklab/nucleo");
      const dados = await obterDados();
      let pedido: Pedido;
      try {
        pedido = nucleo.decodificarPedido(achado.codigo);
      } catch {
        setFalha("PEDIDO_MALFORMADO");
        return;
      }
      // Antes de gerar: o pedido é coerente? Sem isso ele poderia mostrar um valor e levar outro.
      const conferencia = await nucleo.conferirPedido({ pedido, fontes: dados.fontes });
      if (!conferencia.ok || conferencia.dados === null) {
        setFalha(conferencia.falha ?? "ERRO_INESPERADO");
        return;
      }
      // Pedido que veio pelo link: a validade, o contato e a moeda de quem pediu valem para ele.
      const extras = extrasDoLink.current?.codigo === achado.codigo ? extrasDoLink.current : null;
      setAberto({ pedido, dados: conferencia.dados, moeda: extras?.moeda ?? moedaDoPedidoGuardada(armazenamentoLocal(), pedido.desafio) });
      setExtrasDoPedido(extras);
      if (extras && nucleo.pedidoVencido(extras.validoAte, Math.floor(Date.now() / 1000))) setVencidoEm(extras.validoAte);

      const lista = await dados.exemplos();
      setExemplos(lista);
      const lembrada = carteiraDoLink.current ?? carteiraGuardada();
      const doExtrato = lembrada === null ? undefined : lista.find((e) => e.carteira.toLowerCase() === lembrada);
      setCarteiraSemExemplo(lembrada !== null && doExtrato === undefined);
      setEscolhido(doExtrato?.rotulo ?? (lembrada === null ? (lista[0]?.rotulo ?? null) : null));

      // Um comprovante já gerado nesta aba para este pedido volta à tela (ex.: depois de trocar o idioma).
      const jaGerado = comprovanteGuardado(pedido.desafio);
      if (jaGerado !== null) {
        try {
          setFeito({ codigo: jaGerado, codigoLink: nucleo.codificarRespostaParaLink(nucleo.decodificarResposta(jaGerado)), ms: null });
        } catch {
          // guardado estragado: a pessoa gera de novo
        }
      }

      // Tamanho do grupo, com a foto conferida contra a raiz publicada. Se não der, fica sem o número.
      try {
        const fotoBaixada = await dados.foto(pedido.snapshotId);
        const raiz = await dados.fontes.raizPublicada(pedido.snapshotId);
        if (raiz !== null && (await nucleo.conferirFoto(fotoBaixada, raiz))) {
          setGrupo(nucleo.grupoDeAnonimato(nucleo.validarFoto(fotoBaixada), BigInt(pedido.minimo)));
          setTxDaFoto(txDaFotoPublica(fotoBaixada));
          // Guarda a foto conferida e carrega o motor já, sem esperar o toque em "Gerar".
          const guardada = { snapshotId: pedido.snapshotId, foto: fotoBaixada, raiz };
          fotoConferida.current = guardada;
          void obterMotor().then(
            () => {
              if (fotoConferida.current === guardada) setTudoNoAparelho(true);
            },
            () => {}, // sem o motor agora, o "Gerar" tenta de novo e avisa se não conseguir
          );
        }
      } catch {
        setGrupo(null);
      }
    } catch (erro) {
      if (ehSemDados(erro)) setSemDados(true);
      else setFalha("FONTE_INDISPONIVEL");
    } finally {
      setAbrindo(false);
    }
  }

  /**
   * Pedido de exemplo com um toque (demonstração): o mesmo que /verificar faria para uma
   * imobiliária pedindo pelo menos R$ 60 mil para aluguel, com o preço publicado da foto atual.
   * Fica guardado neste navegador, como qualquer pedido feito aqui, e abre na hora.
   */
  async function simularPedido() {
    if (!pronto || semDados || simulando || abrindo) return;
    setFalha(null);
    setSimulando(true);
    try {
      const nucleo = await import("@hacklab/nucleo");
      const dados = await obterDados();
      const foto = await dados.fotoAtual();
      if (foto === null) {
        setFalha("SEM_FOTO");
        return;
      }
      const versao = await dados.fontes.versaoAtual(foto);
      const publicado = versao === null ? null : await dados.fontes.valor(foto, versao);
      if (publicado === null) {
        setFalha("VALOR_AUSENTE");
        return;
      }
      // Em outra moeda, o valor vira reais aqui, pelo câmbio de mercado de agora (lib/moeda-do-pedido.ts).
      const moeda = motivoProprio === "INVESTIDOR_QUALIFICADO" ? "BRL" : moedaPropria;
      const preparado = await prepararValorDoPedido({ texto: valorProprio, moeda, locale, cambioBRLporUSD6: BigInt(publicado.cambioBRLporUSD6) });
      if (!preparado.ok && preparado.falha === "SEM_CAMBIO") {
        setFalha("SEM_CAMBIO");
        return;
      }
      const valorBRL6 = preparado.ok ? preparado.valorBRL6 : VALOR_DE_EXEMPLO_BRL6;
      const pedido = await nucleo.criarPedido({
        motivo: motivoProprio,
        valorBRL6,
        snapshotId: foto,
        valor: publicado,
      });
      nucleo.criarRegistroLocal(armazenamentoLocal()).guardarPedido(pedido);
      if (preparado.ok && preparado.moedaDoPedido) guardarMoedaDoPedido(armazenamentoLocal(), pedido.desafio, preparado.moedaDoPedido);
      const codigo = nucleo.codificarPedido(pedido);
      setColado(codigo);
      setSimulando(false);
      await abrirPedido(codigo);
    } catch (erro) {
      if (ehSemDados(erro)) setSemDados(true);
      else setFalha("FONTE_INDISPONIVEL");
    } finally {
      setSimulando(false);
    }
  }

  async function gerar() {
    const exemplo = exemplos?.find((e) => e.rotulo === escolhido);
    if (!aberto || !exemplo || gerando || vencidoEm !== null) return;
    setFalha(null);
    setSituacao(null);
    setFeito(null);
    setGerando(true);
    try {
      const nucleo = await import("@hacklab/nucleo");
      const dados = await obterDados();
      const { pedido } = aberto;

      // "Não consegui baixar" e "não existe" são respostas diferentes de "não confere".
      let fotoBaixada: unknown;
      let raizPublicada: bigint | null;
      const guardada = fotoConferida.current;
      if (guardada !== null && guardada.snapshotId === pedido.snapshotId) {
        // Já baixada e conferida ao abrir este pedido: nada é pedido à rede agora. A foto de um
        // número não muda (o contrato nunca sobrescreve uma raiz), e quem confere lê tudo de novo.
        fotoBaixada = guardada.foto;
        raizPublicada = guardada.raiz;
      } else {
        try {
          fotoBaixada = await dados.foto(pedido.snapshotId);
          raizPublicada = await dados.fontes.raizPublicada(pedido.snapshotId);
        } catch {
          setFalha("FONTE_INDISPONIVEL");
          return;
        }
      }
      if (raizPublicada === null) {
        setFalha("RAIZ_NAO_PUBLICADA");
        return;
      }
      // A foto baixada só vale se a raiz recalculada aqui for a publicada no contrato.
      if (!(await nucleo.conferirFoto(fotoBaixada, raizPublicada))) {
        setFalha("FOTO_NAO_CONFERE");
        return;
      }
      setTxDaFoto(txDaFotoPublica(fotoBaixada));
      const segredo = nucleo.hexParaCampo(exemplo.segredo);
      if (segredo === null) {
        setFalha("ERRO_INESPERADO");
        return;
      }
      const preparo = await nucleo.prepararEntrada({ segredo, foto: nucleo.validarFoto(fotoBaixada), pedido });
      if (preparo.situacao !== "PRONTO") {
        setSituacao(preparo.situacao);
        return;
      }

      const inicio = performance.now();
      const motor = await obterMotor({ aoProgredir: setEtapa });
      const comprovante = await motor.gerarComprovante(preparo.entrada);
      const resposta = nucleo.montarResposta(comprovante, pedido.snapshotId);
      const codigo = nucleo.codificarResposta(resposta);
      guardarComprovante(pedido.desafio, codigo);
      setFeito({ codigo, codigoLink: nucleo.codificarRespostaParaLink(resposta), ms: Math.round(performance.now() - inicio) });
    } catch {
      setFalha("ERRO_INESPERADO");
    } finally {
      setGerando(false);
      setEtapa(null);
    }
  }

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
      const nucleo0 = await import("@hacklab/nucleo");
      const fragmento = window.location.hash.replace(/^#/, "");
      if (fragmento.startsWith("carteira=")) {
        const carteira = new URLSearchParams(fragmento).get("carteira") ?? "";
        carteiraDoLink.current = /^0x[0-9a-fA-F]{40}$/.test(carteira) ? carteira.toLowerCase() : null;
        if (carteiraDoLink.current !== null) naSessao(CHAVE_CARTEIRA, carteiraDoLink.current);
      }
      // Link do pedido enviado por WhatsApp ou e-mail: validade e contato de quem pediu vêm depois do código.
      const lido = nucleo0.lerFragmentoDoPedido(window.location.hash);
      if (lido !== null) extrasDoLink.current = lido;
      // O link do pedido traz o código depois do "#": abre sozinho. Outro fragmento qualquer
      // (ex.: "#conteudo", do atalho de pular para o conteúdo) não é código e é ignorado.
      const doLink = extrairCodigo(window.location.hash);
      if (doLink !== null) {
        setColado(doLink.codigo);
        await abrirPedido(doLink.codigo);
        return;
      }
      // Sem pedido no link: mostra os pedidos que este navegador já fez, se houver.
      const nucleo = await import("@hacklab/nucleo");
      const feitos = nucleo.criarRegistroLocal(armazenamentoLocal()).pedidos().slice(0, 3);
      setPedidosDaqui(feitos.map((pedido) => ({ pedido, codigo: nucleo.codificarPedido(pedido) })));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto]);

  const dicaDoPedido = semDados ? null : !pronto ? t("estadoPreparando") : colado.trim() === "" ? t("dica.colarVazio") : null;
  const dicaDoGerar = semDados ? null : !pronto ? t("estadoPreparando") : escolhido === null ? t("dica.semCarteira") : null;

  // Cada dado do pedido leva à sua fonte no registro público (só com dados da rede).
  const registro = linksDaTela(origem, aberto?.pedido.snapshotId, txDaFoto);
  const dataDoPedido = aberto?.dados.dataISO ? formatarData(aberto.dados.dataISO, locale) : null;
  // r2 no link: só letras maiúsculas e algarismos, para o WhatsApp não quebrar o link com formatação.
  const linkDoComprovante = feito && typeof window !== "undefined" ? `${window.location.origin}/${locale}/verificar#${feito.codigoLink}` : "";
  const contato = extrasDoPedido?.contato ?? null;
  const mensagemDeVolta =
    feito && aberto ? t("responder.texto", { motivo: tc(`motivo.${aberto.dados.motivo}`), link: linkDoComprovante }) : "";
  const assuntoDeVolta = t("responder.assunto");
  const linkWhatsApp = `https://wa.me/${contato?.tipo === "WHATSAPP" ? contato.numero : ""}?text=${encodeURIComponent(mensagemDeVolta)}`;
  const linkEmail = `mailto:${contato?.tipo === "EMAIL" ? contato.endereco : ""}?subject=${encodeURIComponent(assuntoDeVolta)}&body=${encodeURIComponent(mensagemDeVolta)}`;
  const formatarVencimento = (s: number) =>
    new Intl.DateTimeFormat(idiomaIntl(locale), { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(s * 1000));

  return (
    <div className={estilos.bloco}>
      <Palco pose="explicando">
        <h1>{t("titulo")}</h1>
        <p>{t("explicacao")}</p>
      </Palco>
      {/* Linha de estado com a mesma altura antes e depois de pronta: a página não pula. */}
      {semDados ? (
        <p role="alert" className="caixa-aviso" data-campo="sem-dados">
          <span>{tc("semDados")}</span>
        </p>
      ) : (
        // Pronto não precisa de frase: só a espera é dita. O leitor de tela ouve os dois.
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

      {/* O pedido de exemplo precisa ficar guardado para quem confere achar: sem isso, não é oferecido. */}
      {!aberto && !semDados && podeGuardar && (
        <section className="cartao" data-campo="simular">
          <div className={estilos.bloco}>
            <h2>{t("simular.titulo")}</h2>
            <p>{t("simular.texto")}</p>
            <fieldset className={estilos.opcoes}>
              <legend>{t("simular.motivo")}</legend>
              {(["ALUGUEL", "FINANCIAMENTO", "EMPRESTIMO", "INVESTIDOR_QUALIFICADO", "OUTRO"] as const).map((m) => (
                <label key={m} className="escolha">
                  <input
                    type="radio"
                    name="motivo-proprio"
                    checked={motivoProprio === m}
                    onChange={() => {
                      setMotivoProprio(m);
                      setValorProprio(m === "INVESTIDOR_QUALIFICADO" ? "1000000" : "60000");
                    }}
                  />
                  {tc(`motivo.${m}`)}
                </label>
              ))}
            </fieldset>
            <div className={estilos.campo}>
              <CampoMoeda id="moeda-propria" moeda={moedaPropria} aoMudar={setMoedaPropria} soReais={motivoProprio === "INVESTIDOR_QUALIFICADO"} />
            </div>
            <div className={estilos.campo}>
              <label htmlFor="valor-proprio">{t("simular.valor")}</label>
              <input
                id="valor-proprio"
                inputMode="decimal"
                autoComplete="off"
                aria-describedby="valor-proprio-eco"
                value={valorProprio}
                onChange={(e) => setValorProprio(e.target.value)}
              />
              <p id="valor-proprio-eco" className={estilos.eco} data-campo="valor-proprio-eco">
                {(() => {
                  const lido = valorDoPedido(valorProprio, locale);
                  const m = motivoProprio === "INVESTIDOR_QUALIFICADO" ? "BRL" : moedaPropria;
                  return lido === null ? null : t("simular.valorLido", { valor: textoNaMoeda(lido, m, locale) });
                })()}
              </p>
            </div>
            <p className={estilos.acao}>
              <button
                type="button"
                className="botao botao-primario"
                disabled={!pronto || simulando || abrindo}
                aria-describedby={!pronto ? "dica-simular" : undefined}
                onClick={simularPedido}
              >
                {simulando || abrindo ? t("simular.abrindo") : t("simular.botao")}
              </button>
            </p>
            {!pronto && (
              <p id="dica-simular" className={estilos.dica}>
                {t("estadoPreparando")}
              </p>
            )}
          </div>
        </section>
      )}

      {!aberto && (
        <section className="cartao" data-campo="colar-pedido">
          <h2>{t("jaRecebeu")}</h2>
          <form
            className={estilos.bloco}
            onSubmit={(evento) => {
              evento.preventDefault();
              if (pronto && !semDados && colado.trim() !== "") void abrirPedido(colado);
            }}
          >
            <div className={estilos.campo}>
              <label htmlFor="pedido">{t("colarPedido")}</label>
              <textarea id="pedido" className={`${estilos.texto} ${estilos.codigo}`} value={colado} onChange={(evento) => setColado(evento.target.value)} />
            </div>
            <p className={estilos.acao}>
              <button
                type="submit"
                className="botao botao-primario"
                disabled={!pronto || semDados || abrindo || colado.trim() === ""}
                aria-describedby={dicaDoPedido ? "dica-abrir" : undefined}
              >
                {t("abrirPedido")}
              </button>
            </p>
            {dicaDoPedido && (
              <p id="dica-abrir" className={estilos.dica}>
                {dicaDoPedido}
              </p>
            )}
          </form>
          {pedidosDaqui.length > 0 && (
            <div className={estilos.bloco} data-campo="pedidos-daqui">
              <h2>{t("pedidosDaqui")}</h2>
              {pedidosDaqui.map(({ pedido, codigo }) => (
                <p key={codigo} className={estilos.linha}>
                  <span>
                    {t("pedidoCurto", {
                      comparacao: comparacao(pedido.motivo === "INVESTIDOR_QUALIFICADO"),
                      valor: textoDoValorDoPedido(BigInt(pedido.valorBRL6), moedaDoPedidoGuardada(armazenamentoLocal(), pedido.desafio), locale),
                      motivo: tc(`motivo.${pedido.motivo}`),
                    })}
                  </span>
                  <button type="button" className="botao botao-secundario" disabled={!pronto || semDados || abrindo} onClick={() => abrirPedido(codigo)}>
                    {t("usarPedido")}
                  </button>
                </p>
              ))}
            </div>
          )}
        </section>
      )}

      {falha && (
        <p role="alert" className="caixa-aviso caixa-aviso-erro" data-campo="falha" data-codigo={falha}>
          <span>{tc(`falha.${falha}`)}</span>
        </p>
      )}

      {aberto && (
        <section className="cartao" data-campo="pedido">
          <div className={estilos.bloco}>
            <p className={estilos.resumoDoPedido}>
              {t("pediram", {
                comparacao: comparacao(aberto.dados.estrito),
                valor: textoDoValorDoPedido(aberto.dados.valorBRL6, aberto.moeda, locale),
                data: aberto.dados.dataISO ? formatarData(aberto.dados.dataISO, locale) : "",
                motivo: tc(`motivo.${aberto.dados.motivo}`),
              })}
            </p>
            <EquivalenciaDaMoeda valorBRL6={aberto.dados.valorBRL6} moeda={aberto.moeda} locale={locale} />
            {/* Conta, atalhos para o registro e grupo de anonimato: a um toque, para quem quer conferir. */}
            <details className={estilos.detalhes}>
              <summary>{tcomum("comoFunciona")}</summary>
            {aberto.dados.minimo !== null &&
              aberto.dados.precoCotaUSD6 !== null &&
              aberto.dados.cambioBRLporUSD6 !== null &&
              aberto.dados.dataISO && (
                <ConversaoDoPedido
                  valorBRL6={aberto.dados.valorBRL6}
                  minimo={aberto.dados.minimo}
                  estrito={aberto.dados.estrito}
                  precoCotaUSD6={aberto.dados.precoCotaUSD6}
                  cambioBRLporUSD6={aberto.dados.cambioBRLporUSD6}
                  dataISO={aberto.dados.dataISO}
                  locale={locale}
                />
              )}
            <AtalhosDoPedido foto={registro?.foto} preco={registro?.preco} />
            {/* Só aparece quando a foto conferida e o motor já estão no aparelho: aí a frase é verdadeira. */}
            {tudoNoAparelho && <p data-campo="sem-rede">{t("semRede")}</p>}
            </details>
            {grupo !== null && (
              <p data-campo="grupo" data-tamanho={grupo} className={grupo < 5 ? "caixa-aviso" : estilos.soLeitor}>
                <span>
                  {t("grupo", { n: grupo })}
                  {grupo < 5 && <strong> {t("grupoPequeno")}</strong>}
                  {/* A lista pública é um arquivo do próprio site, não do explorador: link comum. */}
                  {registro && (
                    <>
                      {" "}
                      <a href={registro.arquivoDaFoto} target="_blank" rel="noopener noreferrer" data-link="foto-do-grupo">
                        {tc("noRegistro.listaPublica")}
                        <span className={estilos.soLeitor}> {tm("noRegistro.novaAba")}</span>
                      </a>
                    </>
                  )}
                </span>
              </p>
            )}
            {vencidoEm !== null && (
              <p role="alert" className="caixa-aviso caixa-aviso-erro" data-campo="vencido">
                <span>{t("vencido", { data: formatarVencimento(vencidoEm) })}</span>
              </p>
            )}
            {carteiraSemExemplo && (
              <p role="status" className="caixa-aviso" data-campo="carteira-sem-exemplo">
                <span>{t("carteiraSemExemplo")}</span>
              </p>
            )}

            {exemplos !== null && exemplos.length === 0 && (
              <p className="caixa-aviso">
                <span>{t("semExemplos")}</span>
              </p>
            )}
            {exemplos !== null && exemplos.length > 0 && (
              <>
                <fieldset className={estilos.opcoes} disabled={gerando}>
                  <legend>{t("escolha")}</legend>
                  {exemplos.map((e) => (
                    <label key={e.rotulo} className="escolha">
                      <input
                        type="radio"
                        name="exemplo"
                        value={e.rotulo}
                        checked={escolhido === e.rotulo}
                        onChange={() => {
                          // Trocar de carteira invalida o que foi gerado para a anterior.
                          setEscolhido(e.rotulo);
                          setSituacao(null);
                          setFeito(null);
                        }}
                      />
                      {t(`exemplo.${ROTULOS_CONHECIDOS.includes(e.rotulo) ? e.rotulo : "outra"}`)}{" "}
                      <span className={estilos.suave}>{encurtar(e.carteira)}</span>
                    </label>
                  ))}
                </fieldset>
                <p className={estilos.acao} data-campo="gerar">
                  <button
                    type="button"
                    className="botao botao-primario"
                    disabled={!pronto || semDados || gerando || escolhido === null || vencidoEm !== null}
                    aria-describedby={dicaDoGerar ? "dica-gerar" : undefined}
                    onClick={gerar}
                  >
                    {gerando ? t("gerando") : t("gerar")}
                  </button>
                </p>
                {dicaDoGerar && (
                  <p id="dica-gerar" className={estilos.dica}>
                    {dicaDoGerar}
                  </p>
                )}
              </>
            )}
            {etapa && gerando && (
              <div className="progresso" role="status">
                <p id="etapa-gerar">{tc(`etapa.${etapa}`)}</p>
                <progress aria-labelledby="etapa-gerar" />
              </div>
            )}
            {situacao && (
              <p role="alert" className="caixa-aviso caixa-aviso-erro" data-campo="situacao" data-codigo={situacao}>
                <span>{t(`situacao.${situacao}`)}</span>
              </p>
            )}
          </div>
        </section>
      )}

      {/* A região existe desde o começo, para o leitor de tela anunciar quando o comprovante fica pronto. */}
      <div aria-live="polite">
        {feito && (
          <section className="cartao" data-campo="comprovante">
            <div className={estilos.bloco}>
              <h2>{t("pronto")}</h2>
              <p>{t("prontoExplicacao")}</p>
              {/* Volta para quem pediu, pelo canal que veio no link. <a> comuns: quem envia é a própria pessoa. */}
              <h3>{t("responder.titulo")}</h3>
              <p className={estilos.acao}>
                <a
                  className={`botao ${contato?.tipo === "EMAIL" ? "botao-secundario" : "botao-primario"}`}
                  href={linkWhatsApp}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-campo="responder-whatsapp"
                >
                  {t("responder.whatsapp")}
                </a>
                <a className={`botao ${contato?.tipo === "EMAIL" ? "botao-primario" : "botao-secundario"}`} href={linkEmail} data-campo="responder-email">
                  {t("responder.email")}
                </a>
              </p>
              {/* O próximo passo da demonstração vem primeiro, num toque. <a> comum (ADR 0011). */}
              <p className={estilos.acao}>
                <a className="botao botao-secundario" href={linkDoComprovante} data-campo="duas-partes">
                  {t("duasPartes")}
                </a>
              </p>
              <details className={estilos.enviar}>
                <summary>{t("enviar")}</summary>
                <div className={estilos.bloco}>
                  <CampoDeCodigo id="link-do-comprovante" rotulo={t("linkDoComprovante")} valor={linkDoComprovante} />
                  <p className={estilos.suave}>{t("seCortar")}</p>
                  <CampoDeCodigo id="texto-do-comprovante" rotulo={t("comprovante")} valor={feito.codigo} />
                </div>
              </details>
            </div>
          </section>
        )}
      </div>

      {feito && <NaoMostra />}
    </div>
  );
}
