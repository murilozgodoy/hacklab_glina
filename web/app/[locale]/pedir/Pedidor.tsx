"use client";

// Tela de quem pede o comprovante (imobiliária, banco): fluxo "pedido de comprovação". Dono: B (Nader).
// 1. Escolhe o motivo e o valor; 2. envia o link por WhatsApp ou e-mail, com a mensagem pronta.
// A pessoa comprova e manda de volta, pelo mesmo canal, o link do comprovante; quem pediu abre esse
// link neste aparelho (o pedido fica guardado aqui) e vê o resultado em /verificar. Sem servidor.
//
// Privacidade: o contato que a pessoa deixa para receber a resposta vai só no fragmento (#) do link
// do pedido. Não é guardado neste navegador nem enviado a servidor nenhum.
// Tela principal sem palavra técnica (seção 4.2).
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { Motivo, Pedido } from "@hacklab/nucleo";
import { BotaoCopiar } from "@/components/Comprovante";
import estilos from "@/components/comprovante.module.css";
import { armazenamentoLocal, ehSemDados, obterDados, podeGuardarNesteNavegador, type OrigemDosDados } from "@/lib/dados";
import { formatarReais, idiomaIntl } from "@/lib/formatos";
import { useIsolamento } from "@/lib/isolamento";
import { lerPreenchimentoDoPedir } from "@/lib/link-do-pedir";
import { ecoDoValor, valorDoPedido } from "../verificar/valor";
import { Palco } from "@/components/Palco";
import { CampoMoeda, EquivalenciaDaMoeda } from "@/components/MoedaDoPedido";
import { prepararValorDoPedido, simboloDaMoeda, textoDoValorDoPedido, textoNaMoeda } from "@/lib/moeda-do-pedido";
import { guardarMoedaDoPedido, type MoedaDoPedido } from "@hacklab/nucleo/moeda-do-pedido";
import type { Moeda } from "@hacklab/nucleo/cambio";

const MOTIVOS: Motivo[] = ["ALUGUEL", "FINANCIAMENTO", "EMPRESTIMO", "INVESTIDOR_QUALIFICADO", "OUTRO"];
const SUGESTAO: Record<Motivo, string> = { ALUGUEL: "60000", FINANCIAMENTO: "60000", EMPRESTIMO: "60000", OUTRO: "60000", INVESTIDOR_QUALIFICADO: "1000000" };
const PISO_QUALIFICADO_BRL6 = 1_000_000_000_000n;

type Falha = "SEM_CAMBIO" | "VALOR_DO_PEDIDO_INVALIDO" | "VALOR_BAIXO_PARA_QUALIFICADO" | "SEM_FOTO" | "VALOR_AUSENTE" | "VALOR_INVALIDO" | "FONTE_INDISPONIVEL" | "CONTATO_INVALIDO";
type Feito = { pedido: Pedido; validoAte: number; link: string; moeda: MoedaDoPedido | null };

export function Pedidor({ locale }: { locale: string }) {
  const t = useTranslations("pedir");
  const tv = useTranslations("verificar");
  const tc = useTranslations("comprovante");
  const isolamento = useIsolamento();
  const pronto = isolamento === "isolado" || isolamento === "sem-isolamento";

  const [origem, setOrigem] = useState<OrigemDosDados | null>(null);
  const [semDados, setSemDados] = useState(false);
  const [motivo, setMotivo] = useState<Motivo>("ALUGUEL");
  const [valor, setValor] = useState(SUGESTAO.ALUGUEL);
  const [moeda, setMoeda] = useState<Moeda>("BRL");
  const valorDigitado = useRef(false);
  const [contatoTexto, setContatoTexto] = useState("");
  const [gerando, setGerando] = useState(false);
  const [falha, setFalha] = useState<Falha | null>(null);
  const [feito, setFeito] = useState<Feito | null>(null);
  const [podeGuardar, setPodeGuardar] = useState(true);
  const [preenchido, setPreenchido] = useState(false);

  useEffect(() => {
    if (!pronto) return;
    setPodeGuardar(podeGuardarNesteNavegador());
    // Link "…/pedir#motivo=…&valor=…": só preenche o formulário. Nada é criado sozinho: quem cria o
    // pedido é a pessoa, no botão. Lido depois de `pronto`, porque a recarga do isolamento mantém o "#".
    const doLink = lerPreenchimentoDoPedir(window.location.hash);
    if (doLink) {
      setMotivo(doLink.motivo);
      setValor(doLink.valor);
      // Conta como valor digitado: trocar o motivo não põe a sugestão por cima do valor do link.
      valorDigitado.current = true;
      setPreenchido(true);
    }
    obterDados()
      .then((d) => setOrigem(d.origem))
      .catch((erro) => ehSemDados(erro) && setSemDados(true));
  }, [pronto]);

  const comparacao = (estrito: boolean) => (estrito ? tv("maisDe") : tv("pelomenos"));
  const formatarValidade = (s: number) =>
    new Intl.DateTimeFormat(idiomaIntl(locale), { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(s * 1000));

  async function criar(evento: FormEvent) {
    evento.preventDefault();
    if (!pronto || semDados || gerando) return;
    setFalha(null);
    const nucleo = await import("@hacklab/nucleo");
    const digitado = valorDoPedido(valor, locale);
    if (digitado === null) return setFalha("VALOR_DO_PEDIDO_INVALIDO");
    if (motivo === "INVESTIDOR_QUALIFICADO" && digitado < PISO_QUALIFICADO_BRL6) return setFalha("VALOR_BAIXO_PARA_QUALIFICADO");
    const contato = contatoTexto.trim() === "" ? null : nucleo.lerContato(contatoTexto);
    if (contatoTexto.trim() !== "" && contato === null) return setFalha("CONTATO_INVALIDO");
    setGerando(true);
    try {
      const dados = await obterDados();
      const foto = await dados.fotoAtual();
      if (foto === null) return setFalha("SEM_FOTO");
      const versao = await dados.fontes.versaoAtual(foto);
      const publicado = versao === null ? null : await dados.fontes.valor(foto, versao);
      if (publicado === null) return setFalha("VALOR_AUSENTE");
      // Em outra moeda, o valor vira reais aqui, pelo câmbio de mercado de agora (lib/moeda-do-pedido.ts).
      // Investidor qualificado fica em reais: a regra da CVM é em reais.
      const preparado = await prepararValorDoPedido({
        texto: valor,
        moeda: motivo === "INVESTIDOR_QUALIFICADO" ? "BRL" : moeda,
        locale,
        cambioBRLporUSD6: BigInt(publicado.cambioBRLporUSD6),
      });
      if (!preparado.ok) return setFalha(preparado.falha);
      const { valorBRL6, moedaDoPedido } = preparado;
      let pedido: Pedido;
      try {
        pedido = await nucleo.criarPedido({ motivo, valorBRL6, snapshotId: foto, valor: publicado });
      } catch {
        return setFalha("VALOR_INVALIDO");
      }
      // Guardado aqui: quando a resposta chegar, /verificar acha o pedido, a validade e se já foi usado.
      const registro = nucleo.criarRegistroLocal(armazenamentoLocal());
      const validoAte = Math.floor(Date.now() / 1000) + nucleo.VALIDADE_PEDIDO_S;
      registro.guardarPedido(pedido);
      registro.guardarValidade(pedido.desafio, validoAte);
      if (moedaDoPedido) guardarMoedaDoPedido(armazenamentoLocal(), pedido.desafio, moedaDoPedido);
      // No link vai o p2: só algarismos e pontos, que o WhatsApp não transforma em formatação.
      const fragmento = nucleo.montarFragmentoDoPedido({ codigo: nucleo.codificarPedidoParaLink(pedido), validoAte, contato, moeda: moedaDoPedido });
      // O contato digitado some da tela: daqui em diante ele só existe dentro do link.
      setContatoTexto("");
      setFeito({ pedido, validoAte, link: `${window.location.origin}/${locale}/provar#${fragmento}`, moeda: moedaDoPedido });
    } catch (erro) {
      if (ehSemDados(erro)) setSemDados(true);
      else setFalha("FONTE_INDISPONIVEL");
    } finally {
      setGerando(false);
    }
  }

  const eco = ecoDoValor(valor, locale);
  const moedaDoCampo: Moeda = motivo === "INVESTIDOR_QUALIFICADO" ? "BRL" : moeda;
  const estrito = feito?.pedido.motivo === "INVESTIDOR_QUALIFICADO";
  const mensagem = feito
    ? t("mensagem.texto", {
        motivo: tc(`motivo.${feito.pedido.motivo}`),
        comparacao: comparacao(estrito),
        valor: textoDoValorDoPedido(BigInt(feito.pedido.valorBRL6), feito.moeda, locale),
        validade: formatarValidade(feito.validoAte),
        link: feito.link,
      })
    : "";

  return (
    <div className={estilos.bloco}>
      <Palco pose="cofrinho">
        <h1>{t("titulo")}</h1>
        <p>{t("explicacao")}</p>
      </Palco>
      {semDados ? (
        <p role="alert" className="caixa-aviso" data-campo="sem-dados">
          <span>{tc("semDados")}</span>
        </p>
      ) : (
        <p role="status" className={pronto ? estilos.estado : "carregando"}>
          {pronto ? t("estadoPronto") : tv("estadoPreparando")}
        </p>
      )}
      {origem === "desenvolvimento" && (
        <p className="caixa-aviso">
          <span>{tc("dadosDeDesenvolvimento")}</span>
        </p>
      )}
      {!podeGuardar && (
        <p className="caixa-aviso" data-campo="nao-guarda">
          <span>{t("naoGuarda")}</span>
        </p>
      )}
      {preenchido && !feito && (
        <p className="caixa-aviso" data-campo="preenchido">
          <span>{t("preenchido")}</span>
        </p>
      )}

      {!feito && (
        <section className="cartao" aria-labelledby="passo-1">
          <form className={estilos.bloco} onSubmit={criar} noValidate>
            <h2 id="passo-1">{t("passo1")}</h2>
            <fieldset className={estilos.opcoes}>
              <legend>{tv("motivo")}</legend>
              {MOTIVOS.map((m) => (
                <label key={m} className="escolha">
                  <input
                    type="radio"
                    name="motivo"
                    value={m}
                    checked={motivo === m}
                    onChange={() => {
                      setMotivo(m);
                      if (!valorDigitado.current) setValor(SUGESTAO[m]);
                    }}
                  />
                  {tc(`motivo.${m}`)}
                </label>
              ))}
            </fieldset>
            <div className={estilos.campo}>
              <CampoMoeda id="moeda" moeda={moeda} aoMudar={setMoeda} soReais={motivo === "INVESTIDOR_QUALIFICADO"} />
            </div>
            <div className={estilos.campo}>
              <label htmlFor="valor">{t("valor")}</label>
              <div className={estilos.reais}>
                <span className={estilos.prefixo} aria-hidden="true">
                  {simboloDaMoeda(moedaDoCampo, locale)}
                </span>
                <input
                  id="valor"
                  inputMode="decimal"
                  autoComplete="off"
                  aria-describedby="valor-eco"
                  value={valor}
                  onChange={(e) => {
                    valorDigitado.current = true;
                    setValor(e.target.value);
                  }}
                />
              </div>
              <p id="valor-eco" className={estilos.eco} data-campo="valor-eco">
                {eco.tipo === "ok" && tv("valorLido", { valor: textoNaMoeda(eco.valorBRL6, moedaDoCampo, locale) })}
                {eco.tipo === "ilegivel" && tv("valorIlegivel")}
              </p>
            </div>
            <div className={estilos.campo}>
              <label htmlFor="contato">{t("contato")}</label>
              {/* Sem autocomplete: o navegador não deve guardar nem sugerir o contato. */}
              <input id="contato" className={estilos.texto} autoComplete="off" aria-describedby="contato-dica" value={contatoTexto} onChange={(e) => setContatoTexto(e.target.value)} />
              <p id="contato-dica" className={estilos.suave}>
                {t("contatoDica")}
              </p>
            </div>
            <p className={estilos.acao}>
              <button type="submit" className="botao botao-primario" disabled={!pronto || semDados || gerando || valor.trim() === ""}>
                {gerando ? tv("gerando") : t("criar")}
              </button>
            </p>
            {falha && (
              <p role="alert" className="caixa-aviso caixa-aviso-erro" data-campo="falha" data-codigo={falha}>
                <span>{falha === "CONTATO_INVALIDO" ? t("contatoInvalido") : tc(`falha.${falha}`)}</span>
              </p>
            )}
          </form>
        </section>
      )}

      {feito && (
        <section className="cartao" data-campo="pedido" aria-labelledby="passo-2">
          <div className={estilos.bloco}>
            <h2 id="passo-2">{t("passo2")}</h2>
            <p>
              {tv("resumoPedidoSemData", {
                comparacao: comparacao(estrito),
                valor: textoDoValorDoPedido(BigInt(feito.pedido.valorBRL6), feito.moeda, locale),
                motivo: tc(`motivo.${feito.pedido.motivo}`),
              })}{" "}
              {t("validade", { validade: formatarValidade(feito.validoAte) })}
            </p>
            <EquivalenciaDaMoeda valorBRL6={BigInt(feito.pedido.valorBRL6)} moeda={feito.moeda} locale={locale} />
            {/* <a> comuns: abrem o aplicativo de mensagens da própria pessoa, com o texto pronto. Quem envia é ela. */}
            <p className={estilos.acao}>
              <a className="botao botao-primario" href={`https://wa.me/?text=${encodeURIComponent(mensagem)}`} target="_blank" rel="noopener noreferrer" data-campo="enviar-whatsapp">
                {t("enviarWhatsApp")}
              </a>
              <a className="botao botao-secundario" href={`mailto:?subject=${encodeURIComponent(t("mensagem.assunto"))}&body=${encodeURIComponent(mensagem)}`} data-campo="enviar-email">
                {t("enviarEmail")}
              </a>
            </p>
            <details className={estilos.detalhes}>
              <summary>{t("verMensagem")}</summary>
              <div>
                <p data-campo="mensagem" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                  {mensagem}
                </p>
                <BotaoCopiar texto={mensagem} />
              </div>
            </details>
            <p data-campo="depois">{t("depois")}</p>
            <p className={estilos.suave}>
              {/* Modo demonstração: abre a tela de quem comprova neste mesmo navegador. <a> comum (ADR 0011). */}
              <a href={feito.link} data-campo="duas-partes">
                {t("duasPartes")}
              </a>
            </p>
            <p>
              <a href={`/${locale}/pedir`}>{t("novoPedido")}</a>
            </p>
          </div>
        </section>
      )}

      <section className="cartao" aria-labelledby="seguro" data-campo="seguro">
        <h2 id="seguro">{t("seguro.titulo")}</h2>
        <ul className={estilos.lista}>
          {(["senha", "carteira", "instalar", "extrato", "golpe"] as const).map((item) => (
            <li key={item}>{t(`seguro.${item}`)}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
