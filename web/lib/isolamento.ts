// Isolamento da página (seção 5.2 do CLAUDE.md e ADR 0011). Dono: B (Nader).
// O motor do comprovante só usa várias threads com crossOriginIsolated === true,
// e isso é decidido quando o documento carrega. Quem chegou por navegação sem recarga
// (next/link, router.push) herda um documento sem isolamento: aqui recarregamos UMA vez.
import { useEffect, useState } from "react";

/** Marcação na URL que diz "já recarreguei uma vez". Impede o laço. */
export const MARCA_RECARGA = "isolamento";

export type DecisaoIsolamento =
  | { acao: "seguir"; isolado: boolean; url: string }
  | { acao: "recarregar"; url: string };

/** Regra pura, sem tocar no navegador. O fragmento (#...) da URL é sempre mantido. */
export function decidirIsolamento(isolado: boolean, href: string): DecisaoIsolamento {
  const url = new URL(href);
  const jaRecarregou = url.searchParams.has(MARCA_RECARGA);

  if (isolado) {
    // Deu certo: tira a marcação para ela não viajar em link copiado.
    url.searchParams.delete(MARCA_RECARGA);
    return { acao: "seguir", isolado: true, url: url.toString() };
  }
  if (jaRecarregou) {
    // Já tentamos. Segue com uma thread só, e a tela avisa que vai demorar mais.
    return { acao: "seguir", isolado: false, url: href };
  }
  url.searchParams.set(MARCA_RECARGA, "1");
  return { acao: "recarregar", url: url.toString() };
}

export type EstadoIsolamento = "verificando" | "isolado" | "recarregando" | "sem-isolamento";

/**
 * Confere o isolamento ao abrir a página. Só no navegador.
 * Devolve "recarregando" quando acabou de pedir a recarga: quem chama não deve iniciar nada.
 */
export function garantirIsolamento(): Exclude<EstadoIsolamento, "verificando"> {
  const decisao = decidirIsolamento(globalThis.crossOriginIsolated === true, location.href);

  if (decisao.acao === "recarregar") {
    // A busca da URL muda, então o documento é carregado de novo, agora com os headers.
    location.replace(decisao.url);
    return "recarregando";
  }
  if (decisao.url !== location.href) {
    // Mantém o estado do roteador do Next; só a URL visível muda.
    history.replaceState(history.state, "", decisao.url);
  }
  return decisao.isolado ? "isolado" : "sem-isolamento";
}

/** Para componentes cliente: começa em "verificando" e muda depois de conferir. */
export function useIsolamento(): EstadoIsolamento {
  const [estado, setEstado] = useState<EstadoIsolamento>("verificando");
  useEffect(() => {
    setEstado(garantirIsolamento());
  }, []);
  return estado;
}

/**
 * Se a tela continua "preparando" depois de alguns segundos (primeira compilação no modo de
 * desenvolvimento, rede lenta, script bloqueado), a pessoa precisa de uma saída: a tela mostra
 * um aviso com "Recarregar a página" em vez de girar para sempre.
 */
export function useDemorou(pronto: boolean, ms = 10_000): boolean {
  const [demorou, setDemorou] = useState(false);
  useEffect(() => {
    if (pronto) {
      setDemorou(false);
      return;
    }
    const id = setTimeout(() => setDemorou(true), ms);
    return () => clearTimeout(id);
  }, [pronto, ms]);
  return demorou;
}
