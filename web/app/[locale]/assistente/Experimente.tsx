"use client";

// "Experimente aqui, sem conta": cada botão faz a mesma chamada que um assistente faria ao conector
// (lib/assistente/cliente.ts) e mostra o que ele receberia: as frases, os selos e os links.
// Não há conversa simulada nem fala inventada de assistente: a tela mostra só o que sai do site.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { BotaoCopiar } from "@/components/Comprovante";
import { caminhoDoConector, chamarFerramenta, type RespostaDaFerramenta } from "@/lib/assistente/cliente";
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

const SELOS_CONHECIDOS: readonly string[] = ["COMPROVADO", "INFORMADO", "NAO_CONFIRMADO"];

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
      <ul className={s.perguntas}>
        {PERGUNTAS.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              className={`escolha ${s.pergunta}`}
              aria-pressed={atual?.id === p.id}
              data-pergunta={p.id}
              onClick={() => perguntar(p)}
            >
              {textoDa(p)}
            </button>
          </li>
        ))}
      </ul>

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

/** O que o assistente recebe: os blocos (frase, selo, links, subitens) e, sob demanda, o texto cru. */
export function Resposta({ pergunta, resposta, destaque }: { pergunta: string; resposta: RespostaDaFerramenta; destaque?: string }) {
  const t = useTranslations("assistente.pagina.experimente");
  return (
    <div className={s.resposta} data-campo="resposta" data-erro={resposta.erro ? "sim" : "nao"}>
      <h3 className={s.recebe} data-campo="recebe" tabIndex={-1}>
        {t("recebe")}
      </h3>
      <p className={s.perguntaFeita}>{t("perguntaFeita", { pergunta })}</p>
      <p className={s.apoio}>{t("recebeExplica")}</p>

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

      {resposta.blocos.map((bloco, n) => (
        <BlocoDaResposta key={`${bloco.id}-${n}`} bloco={bloco} emDestaque={destaque !== undefined && bloco.id === destaque} />
      ))}

      <details className={s.comoTexto} data-campo="como-texto">
        <summary>{t("comoTexto")}</summary>
        <p className={s.apoio}>{t("comoTextoExplica")}</p>
        <pre className={s.textoCru}>{resposta.texto}</pre>
      </details>

      {/* A resposta pode ser longa: no fim dela, um atalho de volta para as perguntas. */}
      <p className={s.links}>
        <a href="#titulo-experimente" data-link="outra-pergunta">
          {t("outra")}
        </a>
      </p>
    </div>
  );
}

function BlocoDaResposta({ bloco, emDestaque }: { bloco: Bloco; emDestaque: boolean }) {
  const t = useTranslations("assistente.pagina.experimente");
  return (
    <section className={s.bloco} data-bloco={bloco.id} data-destaque={emDestaque ? "sim" : undefined} tabIndex={emDestaque ? -1 : undefined}>
      {emDestaque && <p className={s.aqui}>{t("aqui")}</p>}
      {bloco.titulo && <h4 className={s.blocoTitulo}>{bloco.titulo}</h4>}
      <ul className={s.itens}>
        {bloco.itens.map((item, n) => (
          <ItemDaResposta key={n} item={item} />
        ))}
      </ul>
    </section>
  );
}

function ItemDaResposta({ item }: { item: Item }) {
  const ts = useTranslations("extrato.selo");
  const tn = useTranslations("comum.noRegistro");
  const links = item.links ?? [];
  // Quando o texto do item é o próprio rótulo do link, o texto vira o link (sem repetir).
  const soOLink = links.length === 1 && links[0]!.rotulo === item.texto ? links[0]! : null;
  const novaAba = <span className="so-leitor"> {tn("novaAba")}</span>;
  return (
    <li className={s.item} data-bruto={item.bruto ? "sim" : undefined}>
      {soOLink ? (
        <p className={s.links}>
          <a href={soOLink.href} target="_blank" rel="noopener noreferrer">
            {soOLink.rotulo}
            {novaAba}
          </a>
        </p>
      ) : (
        <p className={item.bruto ? s.bruto : s.texto}>{item.texto}</p>
      )}
      {item.seloTexto !== undefined && (
        <p className={s.linhaDoSelo}>
          {item.selo !== undefined && SELOS_CONHECIDOS.includes(item.selo) ? (
            // O mesmo selo da /cota: a classe global e o texto do catálogo, sem o prefixo "Selo:".
            <span className="selo" data-selo={item.selo}>
              {ts(item.selo)}
            </span>
          ) : (
            <span>{item.seloTexto}</span>
          )}
        </p>
      )}
      {!soOLink && links.length > 0 && (
        <p className={s.links}>
          {links.map((link, n) => (
            <a key={n} href={link.href} target="_blank" rel="noopener noreferrer">
              {link.rotulo}
              {novaAba}
            </a>
          ))}
        </p>
      )}
      {item.sub && item.sub.length > 0 && (
        <ul className={s.sub}>
          {item.sub.map((sub, n) => (
            <ItemDaResposta key={n} item={sub} />
          ))}
        </ul>
      )}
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
  const endereco = origem === null ? "" : `${origem}${caminhoDoConector(idioma)}`;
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
    </div>
  );
}
