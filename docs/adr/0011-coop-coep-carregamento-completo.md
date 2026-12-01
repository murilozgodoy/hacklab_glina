# ADR 0011: COOP/COEP só em /provar e /verificar, com carregamento completo da página

- **Situação:** Decidida pelo Nader, falta o ok do time
- **Data:** 30/11/2026
- **Quem:** Nader
- **No CLAUDE.md:** seção 5.2 (Site)

## Contexto
O `bb.js` só usa várias threads com `crossOriginIsolated === true`, e isso é decidido quando o documento carrega. No site inteiro, os headers bloqueariam imagens e vídeos de outros domínios.

## Decisão
- Os headers `Cross-Origin-Opener-Policy: same-origin` e `Cross-Origin-Embedder-Policy: require-corp` ficam só em `/:locale/provar` e `/:locale/verificar`.
- Links para essas páginas são `<a href>` comuns, **nunca `next/link` nem `router.push`**.
- Ao abrir, a página confere `crossOriginIsolated`. Se for falso, recarrega uma vez. Se ainda falhar, gera com uma thread só e avisa.

## Consequências
- Já implementado em `web/next.config.ts`. Conferido: `/pt/provar` tem os headers e `/pt/cota` não tem.
- Falta testar no Safari do iPhone.
