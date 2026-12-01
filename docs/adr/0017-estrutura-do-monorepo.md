# ADR 0017: Estrutura do monorepo e versões fixadas

- **Situação:** Aceita (o Next.js no lugar de Vite + React era proposta e foi implementado)
- **Data:** 30/11/2026
- **Quem:** Nader
- **No CLAUDE.md:** seções 5.0, 5.3 e 13

## Decisão
Monorepo com **npm workspaces** (`nucleo`, `scripts`, `web`). Contratos e circuito ficam fora dos workspaces porque usam as próprias ferramentas.

| Pasta | Tecnologia |
| --- | --- |
| `contracts/` | Foundry 1.10.1; forge-std v1.17.0 e OpenZeppelin v5.7.0 como **submódulos do git** com tag fixa |
| `circuits/` | Noir, nargo 1.0.0, bb 6.0.0 (CLI). No navegador e no Node, `@noir-lang/noir_js` 1.0.0, igual ao nargo (ainda não instalado) |
| `nucleo/` | TypeScript 6.0.3, viem 2.58.8, `@aztec-foundation/bb.js` 6.0.0, vitest 5.1.2 |
| `scripts/` | tsx 4.23.15, lendo o `.env` da raiz |
| `web/` | Next.js 16.4.6, React 19.3.1, next-intl 4.16.2 |

**Ambiente de cada máquina:** Node 26.14 pelo nvm (o `engines` aceita a partir do 22). Quem usa Windows trabalha no Ubuntu 24.04 do WSL 2, com o repositório em `~/`, e não em `/mnt/c`, que é lento. Motivo, conferido em 30/11: o nargo 1.0.0 só publica versões para Linux e macOS, e o `bbup` recusa outros sistemas.

### Escolhas e o porquê
- **Next.js, não Vite + React:** rotas por idioma e headers por rota (ADRs 0007 e 0011).
- **npm, não pnpm:** o npm já tem workspaces e já está instalado em todas as máquinas.
- **TypeScript 6.0.3, não 7.x:** a 7 é a reescrita em Go e ainda é arriscada com o Next.
- **`@aztec-foundation/bb.js` 6.0.0, não `@aztec/bb.js`:** o `bbup` instalou o `bb` 6.0.0 para o nargo 1.0.0. O `@aztec/bb.js` parou na 5.3.0, e a 6.x é publicada em `@aztec-foundation`. As versões do `nargo`, do `bb` e do `bb.js` andam juntas (ADR 0010). **Não usar a "latest" do bb.js (6.1.0)**, que não acompanha o nargo 1.0.0.
- **Submódulos, não cópia solta:** a versão de cada biblioteca fica registrada no repositório.
- **`proxy.ts`** em vez de `middleware.ts`: é o nome novo no Next 16.

## Conferido em 30/11
`npm test -w nucleo` (2 de 2), `forge build`, `nargo test` e `npm run build` (12 páginas) passam. `/` redireciona para `/pt`.

## Pendências
- Licença do repositório: os `package.json` dizem MIT. Falta o time confirmar e criar o `LICENSE`.
- Vercel: usar `web/` como pasta raiz.
