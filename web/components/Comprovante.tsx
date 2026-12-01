"use client";

// Peças comuns das telas /provar e /verificar. Dono: C (Murilo).
import { useState } from "react";
import { useTranslations } from "next-intl";
import estilos from "./comprovante.module.css";

/** Bloco fixo da seção 4.7: aparece junto de todo resultado. */
export function NaoMostra() {
  const t = useTranslations("comprovante.naoMostra");
  return (
    <section className="cartao" aria-labelledby="nao-mostra">
      <h2 id="nao-mostra">{t("titulo")}</h2>
      <ul className={estilos.lista}>
        {(["lastro", "pagamento", "renda", "foraDoFundo", "pessoa", "preco", "variosPedidos"] as const).map((item) => (
          <li key={item}>{t(item)}</li>
        ))}
      </ul>
    </section>
  );
}

/** Desenho do resultado: ✓ que se desenha (confirmado), ✗ (não confirmado) ou reticências (sem conferir). */
export function IconeDoResultado({ veredito }: { veredito: "sim" | "nao" | "indeterminado" }) {
  return (
    <svg className={estilos.icone} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <circle cx="24" cy="24" r="22" fill="currentColor" />
      {veredito === "sim" && (
        <path className={`${estilos.traco} ${estilos.desenho}`} pathLength={1} d="M14 25 L21 32 L34 17" fill="none" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {veredito === "nao" && (
        <path d="M16.5 16.5 L31.5 31.5 M31.5 16.5 L16.5 31.5" className={estilos.desenho} fill="none" strokeWidth="4.5" strokeLinecap="round" />
      )}
      {veredito === "indeterminado" && (
        <g className={estilos.pontos}>
          <circle cx="15" cy="24" r="2.8" />
          <circle cx="24" cy="24" r="2.8" />
          <circle cx="33" cy="24" r="2.8" />
        </g>
      )}
    </svg>
  );
}

/**
 * "O que quem pediu não viu": carteira, saldo exato e histórico, cada um com o lugar tampado.
 * É só desenho: nenhum dado real passa por aqui. Para o leitor de tela, cada linha diz que fica em segredo.
 */
export function NaoViu() {
  const t = useTranslations("verificar.naoViu");
  return (
    <div className={estilos.naoViu}>
      <h3>{t("titulo")}</h3>
      <ul>
        {(["carteira", "saldo", "historico"] as const).map((item) => (
          <li key={item}>
            <span>
              {t(item)}
              <span className={estilos.soLeitor}>: {t("oculto")}</span>
            </span>
            <span className={estilos.tampa} aria-hidden="true" />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Copia um texto. Se o navegador não deixar, avisa para copiar à mão. */
export function BotaoCopiar({ texto, rotulo }: { texto: string; rotulo?: string }) {
  const t = useTranslations("comprovante");
  const [estado, setEstado] = useState<"parado" | "copiado" | "falhou">("parado");
  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setEstado("copiado");
    } catch {
      setEstado("falhou");
    }
  }
  return (
    <span className={estilos.linha}>
      <button type="button" className="botao botao-secundario" onClick={copiar}>
        {estado === "copiado" ? t("copiado") : (rotulo ?? t("copiar"))}
      </button>
      {estado === "falhou" && <span role="status">{t("naoCopiou")}</span>}
    </span>
  );
}

/** Campo de texto só de leitura, que seleciona tudo ao tocar: é o caminho quando copiar falha. */
export function CampoDeCodigo({ id, rotulo, valor }: { id: string; rotulo: string; valor: string }) {
  return (
    <div className={estilos.campo}>
      <label htmlFor={id}>{rotulo}</label>
      <textarea
        id={id}
        className={`${estilos.texto} ${estilos.codigo}`}
        readOnly
        value={valor}
        onFocus={(evento) => evento.currentTarget.select()}
      />
      <BotaoCopiar texto={valor} />
    </div>
  );
}
