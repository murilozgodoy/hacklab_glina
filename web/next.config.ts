import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

// COOP/COEP só em /provar, /verificar, /pedir, /auditar e /diagnostico (seção 5.2 do CLAUDE.md).
// O bb.js só usa várias threads com crossOriginIsolated === true.
// Links para essas páginas devem ser <a href> comuns, nunca next/link nem router.push.
const coep = { key: "Cross-Origin-Embedder-Policy", value: "require-corp" };
const isolamento = [{ key: "Cross-Origin-Opener-Policy", value: "same-origin" }, coep];

const config: NextConfig = {
  transpilePackages: ["@hacklab/nucleo"],
  async headers() {
    return [
      { source: "/:locale/provar", headers: isolamento },
      { source: "/:locale/verificar", headers: isolamento },
      { source: "/:locale/pedir", headers: isolamento },
      { source: "/:locale/auditar", headers: isolamento },
      // Ferramenta do time. Com ?semIsolamento=1 a página vem sem os headers, para medir o pior caso.
      {
        source: "/:locale/diagnostico",
        missing: [{ type: "query", key: "semIsolamento" }],
        headers: isolamento,
      },
      // O motor roda em workers. Numa página isolada, o script do worker também precisa
      // declarar COEP, senão o navegador pode recusar criá-lo. Nos outros arquivos o header não muda nada.
      { source: "/_next/static/:caminho*", headers: [coep] },
    ];
  },
};

export default withNextIntl(config);
