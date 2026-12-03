"use client";

// "Experimente aqui, sem conta": cada botão faz a mesma chamada que um assistente faria ao conector
// (lib/assistente/cliente.ts) e mostra o que ele receberia: as frases, os selos e os links.
// Não há conversa simulada nem fala inventada de assistente: a tela mostra só o que sai do site.
//
// Desenho (sistema visual v3, 02/12): as perguntas são linhas de um cartão branco, como o menu da
// página inicial. A resposta segue a /cota: o essencial à vista (saldo e valor num cartão, como o
// topo do extrato, e o trecho que responde à pergunta) e o resto recolhido por bloco, abrindo no
// toque. O selo de cada fato aparece como a marca da /cota (✓, i, !), com o texto do selo na
// legenda do topo, para leitor de tela e ao abrir a linha; o texto cru ("Selo: …") fica em "Ver como texto".
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { BotaoCopiar } from "@/components/Comprovante";
import { caminhoDoConector, caminhoParaColar, chamarFerramenta, type RespostaDaFerramenta } from "@/lib/assistente/cliente";
import type { NomeDaFerramenta } from "@/lib/assistente/ferramentas";
import type { Bloco, Idioma, Item } from "@/lib/assistente/tipos";
import s from "./assistente.module.css";

/** Contas de exemplo usadas nas perguntas: a chave do catálogo (extrato.exemplo.<chave>.nome). */
type ContaDeExemplo = "aportes" | "bloqueio";

export type Pergunta = {
  /** Chave do texto do botão: assistente.pagina.experimente.pergunta.<id>. */
  id: string;
  ferramenta: NomeDaFerramenta;
  /** A conta de que a pergunta fala. O nome vai do catálogo, no idioma da página. */
  exemplo?: ContaDeExemplo;
  /** Os outros argumentos da chamada. */
  argumentos: Record<string, string | number>;
  /** Bloco da resposta que responde à pergunta: a tela rola até ele e o destaca. */
  destaque?: string;
};

/** As perguntas prontas. Cada uma chama UMA ferramenta. */
export const PERGUNTAS: readonly Pergunta[] = [
  { id: "saldo", ferramenta: "consultar_extrato", exemplo: "aportes", argumentos: {} },
  { id: "pagamento", ferramenta: "consultar_extrato", exemplo: "aportes", argumentos: {}, destaque: "limites" },
  { id: "bloqueio", ferramenta: "consultar_extrato", exemplo: "bloqueio", argumentos: {}, destaque: "bloqueio" },
  { id: "registro", ferramenta: "ver_registro_original", exemplo: "aportes", argumentos: { movimentacao: 1 } },
  { id: "papeis", ferramenta: "consultar_fundo", argumentos: { parte: "papeis" } },
  { id: "valor", ferramenta: "consultar_fundo", argumentos: { parte: "valor" } },
  { id: "comprovante", ferramenta: "explicar", argumentos: { tema: "comprovante" } },
  { id: "privacidade", ferramenta: "explicar", argumentos: { tema: "privacidade" } },
];

/** Os argumentos da chamada: a conta (pelo nome do catálogo) e o resto. */
export function argumentosDaPergunta(p: Pergunta, nomes: Record<ContaDeExemplo, string>): Record<string, string | number> {
  return p.exemplo ? { conta: nomes[p.exemplo], ...p.argumentos } : { ...p.argumentos };
}

/** As perguntas em dois cartões: as que falam de uma conta de exemplo e as do fundo e do comprovante. */
const GRUPOS = ["conta", "fundo"] as const;
const grupoDa = (p: Pergunta): (typeof GRUPOS)[number] => (p.exemplo ? "conta" : "fundo");

/** Ícone de cada linha (só enfeite, escondido do leitor de tela), no mesmo vocabulário da página inicial e da /cota. */
const ICONE: Record<string, string> = {
  saldo: "≡",
  pagamento: "?",
  bloqueio: "⊘",
  registro: "⌕",
  papeis: "§",
  valor: "$",
  comprovante: "✓",
  privacidade: "⇄",
};

const SELOS_CONHECIDOS: readonly string[] = ["COMPROVADO", "INFORMADO", "NAO_CONFIRMADO"];
const seloConhecido = (selo: string | undefined): selo is string => selo !== undefined && SELOS_CONHECIDOS.includes(selo);

/** Blocos do topo do extrato: à vista, num cartão só, como o saldo e o valor no topo da /cota. */
const TOPO: readonly string[] = ["saldo", "valor"];
/** Blocos que ficam sempre recolhidos: o aviso ao assistente ("Antes de ler") e a fala da Lina. */
const SEMPRE_RECOLHIDOS: readonly string[] = ["aviso", "lina"];

/**
 * Como a resposta se divide na tela. Num extrato (há saldo ou valor), ficam à vista o saldo, o valor
 * e o trecho que responde à pergunta; o resto recolhe por bloco. Nas outras respostas, curtas, tudo
 * fica à vista menos o aviso e a Lina. Nada é escondido do texto: "Ver como texto" mostra tudo.
 */
export function dividirResposta(blocos: readonly Bloco[], destaque?: string) {
  const ehExtrato = blocos.some((b) => TOPO.includes(b.id));
  const emDestaque = destaque === undefined ? undefined : blocos.find((b) => b.id === destaque);
  const resto = blocos.filter((b) => b !== emDestaque);
  // Bloco sem título não tem o que mostrar numa linha recolhida: fica à vista.
  const recolhe = (b: Bloco) => b.titulo !== undefined && (ehExtrato ? !TOPO.includes(b.id) : SEMPRE_RECOLHIDOS.includes(b.id));
  return {
    emDestaque,
    topo: ehExtrato ? resto.filter((b) => TOPO.includes(b.id)) : [],
    aVista: resto.filter((b) => !TOPO.includes(b.id) && !recolhe(b)),
    recolhidos: resto.filter((b) => !TOPO.includes(b.id) && recolhe(b)),
  };
}

/** Os selos conhecidos que aparecem na resposta, na ordem da seção 4.1: viram a legenda do topo. */
function selosDa(blocos: readonly Bloco[]): string[] {
  const vistos = new Set<string>();
  const visitar = (item: Item) => {
    if (seloConhecido(item.selo)) vistos.add(item.selo);
    item.sub?.forEach(visitar);
  };
  blocos.forEach((b) => b.itens.forEach(visitar));
  return SELOS_CONHECIDOS.filter((x) => vistos.has(x));
}

type Estado =
  | { fase: "parado" }
  | { fase: "carregando"; pergunta: Pergunta }
  | { fase: "pronto"; pergunta: Pergunta; resposta: RespostaDaFerramenta }
  | { fase: "falhou"; pergunta: Pergunta };

export function Experimente({ idioma }: { idioma: Idioma }) {
  const t = useTranslations("assistente.pagina.experimente");
  const te = useTranslations("extrato");
  const [estado, setEstado] = useState<Estado>({ fase: "parado" });
  // Só a resposta da última pergunta tocada entra na tela.
  const ultimo = useRef(0);
  const regiao = useRef<HTMLDivElement>(null);

  const nomes: Record<ContaDeExemplo, string> = { aportes: te("exemplo.aportes.nome"), bloqueio: te("exemplo.bloqueio.nome") };
  const textoDa = (p: Pergunta) => t(`pergunta.${p.id}`, { nome: p.exemplo ? nomes[p.exemplo] : "" });

  async function perguntar(p: Pergunta) {
    const numero = ++ultimo.current;
    setEstado({ fase: "carregando", pergunta: p });
    try {
      const resposta = await chamarFerramenta(p.ferramenta, argumentosDaPergunta(p, nomes), idioma);
      if (numero === ultimo.current) setEstado({ fase: "pronto", pergunta: p, resposta });
    } catch {
      // Falha de rede ou resposta ilegível: a tela diz que não consultou. Nunca mostra resposta vazia.
      if (numero === ultimo.current) setEstado({ fase: "falhou", pergunta: p });
    }
  }

  // A resposta fica abaixo dos botões: a tela rola até ela (ou até o trecho que responde à pergunta)
  // e põe o foco ali, para quem usa leitor de tela ouvir o que chegou.
  useEffect(() => {
    if (estado.fase === "parado" || !regiao.current) return;
    const raiz = regiao.current;
    const alvo =
      estado.fase === "pronto"
        ? (raiz.querySelector<HTMLElement>("[data-destaque=sim]") ?? raiz.querySelector<HTMLElement>("[data-campo=recebe]") ?? raiz)
        : raiz;
    const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    alvo.focus({ preventScroll: true });
    alvo.scrollIntoView({ behavior: semMovimento ? "auto" : "smooth", block: "start" });
  }, [estado]);

  const atual = estado.fase === "parado" ? null : estado.pergunta;

  return (
    <div>
      {GRUPOS.map((grupo) => (
        <section key={grupo} className={s.grupo} aria-labelledby={`grupo-${grupo}`}>
          <h3 id={`grupo-${grupo}`} className={s.grupoTitulo}>
            {t(`grupo.${grupo}`)}
          </h3>
          <ul className={s.menu}>
            {PERGUNTAS.filter((p) => grupoDa(p) === grupo).map((p) => (
              <li key={p.id}>
                <button type="button" className={s.pergunta} aria-pressed={atual?.id === p.id} data-pergunta={p.id} onClick={() => perguntar(p)}>
                  <span className={s.icone} aria-hidden="true">
                    {ICONE[p.id]}
                  </span>
                  <span className={s.perguntaTexto}>{textoDa(p)}</span>
                  <span className={s.seta} aria-hidden="true">
                    ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <div ref={regiao} className={s.regiao} tabIndex={-1} data-campo="regiao" data-fase={estado.fase}>
        {estado.fase === "carregando" && (
          <p className="carregando" role="status">
            {t("carregando")}
          </p>
        )}
        {estado.fase === "falhou" && (
          <div className="caixa-aviso caixa-aviso-erro" role="alert" data-campo="falha">
            <p>
              <strong>{t("falha.titulo")}</strong>
            </p>
            <p>{t("falha.texto")}</p>
            <p>
              <button type="button" className="botao botao-secundario" data-acao="tentar-de-novo" onClick={() => perguntar(estado.pergunta)}>
                {te("erro.tentarDeNovo")}
              </button>
            </p>
          </div>
        )}
        {estado.fase === "pronto" && <Resposta pergunta={textoDa(estado.pergunta)} resposta={estado.resposta} destaque={estado.pergunta.destaque} />}
      </div>
    </div>
  );
}

/** O que o assistente recebe: o essencial à vista, o resto por bloco no toque e, sob demanda, o texto cru. */
export function Resposta({ pergunta, resposta, destaque }: { pergunta: string; resposta: RespostaDaFerramenta; destaque?: string }) {
  const t = useTranslations("assistente.pagina.experimente");
  const ts = useTranslations("extrato.selo");
  const { emDestaque, topo, aVista, recolhidos } = dividirResposta(resposta.blocos, destaque);
  const selos = selosDa(resposta.blocos);
  return (
    <div className={s.resposta} data-campo="resposta" data-erro={resposta.erro ? "sim" : "nao"}>
      <header className={s.respostaTopo}>
        <h3 className={s.recebe} data-campo="recebe" tabIndex={-1}>
          {t("recebe")}
        </h3>
        <p className={s.perguntaFeita}>{t("perguntaFeita", { pergunta })}</p>
        <p className={s.apoio}>{t("recebeExplica")}</p>
        {/* A legenda dá o texto de cada marca, como no topo da lista da /cota. */}
        {selos.length > 0 && (
          <p className={s.legenda} data-campo="legenda">
            {selos.map((selo) => (
              <span key={selo} className={s.legendaItem}>
                <span className="selo selo-discreto" data-selo={selo} aria-hidden="true" />
                {ts(selo)}
              </span>
            ))}
          </p>
        )}
      </header>

      {resposta.erro && (
        <div className="caixa-aviso" data-campo="nao-respondeu">
          <p>
            <strong>{t("naoRespondeu.titulo")}</strong>
          </p>
          <p>{t("naoRespondeu.texto")}</p>
          {/* Recusa que chega só com texto: o que a ferramenta disse aparece aqui. */}
          {resposta.blocos.length === 0 && <p>{resposta.texto}</p>}
        </div>
      )}

      {/* O trecho que responde à pergunta vem primeiro, aberto e marcado. */}
      {emDestaque && (
        <section className={`${s.folha} ${s.destaque}`} data-bloco={emDestaque.id} data-destaque="sim" tabIndex={-1}>
          <p className={s.aqui}>{t("aqui")}</p>
          <BlocoAberto bloco={emDestaque} />
        </section>
      )}

      {topo.length > 0 && (
        <div className={`${s.folha} ${s.topo}`}>
          {topo.map((bloco) => (
            <section key={bloco.id} className={s.topoBloco} data-bloco={bloco.id}>
              {bloco.titulo && <h4 className={s.topoRotulo}>{bloco.titulo}</h4>}
              {bloco.itens.map((item, n) => (
                <ItemDoTopo key={n} item={item} />
              ))}
            </section>
          ))}
        </div>
      )}

      {aVista.map((bloco, n) => (
        <section key={`${bloco.id}-${n}`} className={s.folha} data-bloco={bloco.id}>
          <BlocoAberto bloco={bloco} />
        </section>
      ))}

      {recolhidos.length > 0 && (
        <section className={s.resto}>
          <h4 className={s.restoTitulo}>{t("resto")}</h4>
          <div className={s.menu}>
            {recolhidos.map((bloco, n) => (
              <details key={`${bloco.id}-${n}`} className={s.blocoRecolhido} data-bloco={bloco.id}>
                <summary className={s.linhaResumo}>
                  <span className={s.blocoNome}>{bloco.titulo}</span>
                  <span className={s.seta} aria-hidden="true">
                    ›
                  </span>
                </summary>
                <div className={s.blocoAberto}>
                  <Itens itens={bloco.itens} />
                </div>
              </details>
            ))}
          </div>
        </section>
      )}

      <details className={s.comoTexto} data-campo="como-texto">
        <summary>{t("comoTexto")}</summary>
        <p className={s.apoio}>{t("comoTextoExplica")}</p>
        <pre className={s.textoCru}>{resposta.texto}</pre>
      </details>

      {/* A resposta pode ser longa: no fim dela, um atalho de volta para as perguntas. */}
      <p className={s.outra}>
        <a href="#titulo-experimente" data-link="outra-pergunta">
          {t("outra")}
        </a>
      </p>
    </div>
  );
}

function BlocoAberto({ bloco }: { bloco: Bloco }) {
  return (
    <>
      {bloco.titulo && <h4 className={s.blocoTitulo}>{bloco.titulo}</h4>}
      <Itens itens={bloco.itens} />
    </>
  );
}

function Itens({ itens, sub = false }: { itens: readonly Item[]; sub?: boolean }) {
  return (
    <ul className={sub ? s.sub : s.itens}>
      {itens.map((item, n) => (
        <ItemDaResposta key={n} item={item} />
      ))}
    </ul>
  );
}

/** A marca do selo da /cota: só o ✓, i ou !, com o texto para leitor de tela e ao passar o mouse. */
function Marca({ selo }: { selo: string }) {
  const ts = useTranslations("extrato.selo");
  return (
    <span className="selo selo-discreto" data-selo={selo} title={ts(selo)}>
      <span className="so-leitor">{ts(selo)}</span>
    </span>
  );
}

/** A marca com o texto do selo ao lado, como abaixo do saldo na /cota. Selo desconhecido: o texto que veio. */
function SeloComTexto({ item }: { item: Item }) {
  const ts = useTranslations("extrato.selo");
  if (item.seloTexto === undefined) return null;
  if (!seloConhecido(item.selo)) return <p className={s.marca}>{item.seloTexto}</p>;
  return (
    <p className={s.marca}>
      <span className="selo selo-discreto" data-selo={item.selo} aria-hidden="true" />
      {ts(item.selo)}
    </p>
  );
}

function Links({ item }: { item: Item }) {
  const tn = useTranslations("comum.noRegistro");
  const links = item.links ?? [];
  if (links.length === 0) return null;
  return (
    <p className={s.links}>
      {links.map((link, n) => (
        <a key={n} href={link.href} target="_blank" rel="noopener noreferrer">
          {link.rotulo}
          <span className="so-leitor"> {tn("novaAba")}</span>
        </a>
      ))}
    </p>
  );
}

/** O saldo e o valor, como no topo da /cota: o número grande, a marca com o texto do selo e os detalhes no toque. */
function ItemDoTopo({ item }: { item: Item }) {
  const te = useTranslations("extrato");
  const temDetalhes = (item.links ?? []).length > 0 || (item.sub ?? []).length > 0;
  return (
    <div className={s.topoItem}>
      <p className={s.numero}>{item.texto}</p>
      <SeloComTexto item={item} />
      {temDetalhes && (
        <details className={s.detalhes}>
          <summary>{te("verDetalhes")}</summary>
          <div className={s.detalhesCorpo}>
            <Links item={item} />
            {item.sub && item.sub.length > 0 && <Itens itens={item.sub} sub />}
          </div>
        </details>
      )}
    </div>
  );
}

function ItemDaResposta({ item }: { item: Item }) {
  const tn = useTranslations("comum.noRegistro");
  const links = item.links ?? [];
  const sub = item.sub ?? [];
  // Quando o texto do item é o próprio rótulo do link, o texto vira o link (sem repetir).
  const soOLink = links.length === 1 && links[0]!.rotulo === item.texto ? links[0]! : null;
  if (soOLink) {
    return (
      <li className={s.item}>
        <p className={s.links}>
          <a href={soOLink.href} target="_blank" rel="noopener noreferrer">
            {soOLink.rotulo}
            <span className="so-leitor"> {tn("novaAba")}</span>
          </a>
        </p>
        {sub.length > 0 && <Itens itens={sub} sub />}
      </li>
    );
  }
  // Linha copiada do registro: letra de máquina, como na tabela do registro da /cota.
  if (item.bruto) {
    return (
      <li className={s.item} data-bruto="sim">
        <p className={s.bruto}>{item.texto}</p>
      </li>
    );
  }
  // Um fato com selo e detalhes (link, saldo depois, complementos) vira linha da /cota: curta, abre no toque.
  // A marca do selo fica na linha, sempre à vista.
  if (item.seloTexto !== undefined && (links.length > 0 || sub.length > 0)) {
    return (
      <li className={s.item}>
        <details className={s.linha}>
          <summary className={s.linhaResumo}>
            <span className={s.linhaTexto}>
              {item.texto}
              {seloConhecido(item.selo) && <Marca selo={item.selo} />}
            </span>
            <span className={s.seta} aria-hidden="true">
              ›
            </span>
          </summary>
          <div className={s.linhaAberta}>
            <SeloComTexto item={item} />
            <Links item={item} />
            {sub.length > 0 && <Itens itens={sub} sub />}
          </div>
        </details>
      </li>
    );
  }
  return (
    <li className={s.item}>
      <p className={s.texto}>
        {item.texto}
        {seloConhecido(item.selo) && <Marca selo={item.selo} />}
      </p>
      {item.seloTexto !== undefined && !seloConhecido(item.selo) && <SeloComTexto item={item} />}
      <Links item={item} />
      {sub.length > 0 && <Itens itens={sub} sub />}
    </li>
  );
}

const semAssinatura = () => () => {};

/**
 * O endereço que a pessoa cola no assistente. O endereço do site só existe no navegador
 * (window.location.origin): no servidor o campo nasce vazio e é preenchido ao abrir a página.
 */
export function EnderecoDoConector({ idioma }: { idioma: Idioma }) {
  const t = useTranslations("assistente.pagina.ligar");
  const origem = useSyncExternalStore<string | null>(
    semAssinatura,
    () => window.location.origin,
    () => null,
  );
  // O principal traz o cartão do extrato dentro da conversa; o sem cartão fica como reserva.
  const endereco = origem === null ? "" : `${origem}${caminhoParaColar(idioma)}`;
  const semCartao = origem === null ? "" : `${origem}${caminhoDoConector(idioma)}`;
  return (
    <div className={s.endereco}>
      <span id="rotulo-do-endereco" className={s.enderecoRotulo}>
        {t("endereco")}
      </span>
      {/* Texto que quebra a linha, e não um campo: no celular o campo cortava o fim do endereço. */}
      <code className={s.enderecoTexto} data-campo="endereco" aria-labelledby="rotulo-do-endereco">
        {endereco}
      </code>
      {endereco !== "" && <BotaoCopiar texto={endereco} rotulo={t("copiar")} />}
      <p className={s.enderecoNota}>{t("cartao")}</p>
      <p className={s.enderecoNota}>
        {t("semCartao")}{" "}
        <code className={s.enderecoReserva} data-campo="endereco-sem-cartao">
          {semCartao}
        </code>
      </p>
    </div>
  );
}
