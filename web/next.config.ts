import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

// COOP/COEP só em /provar e /verificar (seção 5.2 do CLAUDE.md).
// O bb.js só usa várias threads com crossOriginIsolated === true.
// Links para essas páginas devem ser <a href> comuns, nunca next/link nem router.push.
const isolamento = [
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
];

const config: NextConfig = {
  transpilePackages: ["@hacklab/nucleo"],
  async headers() {
    return [
      { source: "/:locale/provar", headers: isolamento },
      { source: "/:locale/verificar", headers: isolamento },
    ];
  },
};

export default withNextIntl(config);
