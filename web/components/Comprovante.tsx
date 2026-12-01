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
