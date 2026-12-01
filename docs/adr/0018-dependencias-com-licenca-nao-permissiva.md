# ADR 0018: Dependências indiretas com licença não permissiva

- **Situação:** Aplicada em 01/12/2026 pelo Murilo (C, dono do relatório de licenças), com o time dormindo. Conferida na Vercel em 01/12: o primeiro deploy (https://hacklab-glina.vercel.app) instalou e fez o build, e a demo funciona
- **Data:** 30/11/2026
- **Quem:** levantado pelo Nader
- **No CLAUDE.md:** seções 2.7 e 5.3

## Contexto
O Edital proíbe licença de reciprocidade obrigatória (itens 9.5 e 13.5). O time foi além e proibiu GPL, AGPL e LGPL até como dependência indireta. O `license-checker` encontrou, em 30/11:

| Pacote | Licença | Quem traz | Vai para produção? |
| --- | --- | --- | --- |
| `@img/sharp-libvips-darwin-arm64` | LGPL-3.0-or-later | `next` → `sharp` (otimização de imagem) | Sim, instalado com o Next. O projeto não usa `next/image` |
| `lightningcss` | MPL-2.0 | `vitest` → `vite` | Não, só desenvolvimento |

**O pacote muda conforme o sistema (conferido no Linux em 30/11).** O `darwin-arm64` acima é o binário do Mac. No Linux, inclusive na Vercel, o npm instala o `@img/sharp-libvips-linux-x64@1.3.5`, também LGPL-3.0-or-later, e o `lightningcss-linux-x64-gnu@1.33.0`, MPL-2.0. A decisão precisa valer para todos os sistemas, sobretudo para o build da Vercel.

## Opções
1. Tirar o `sharp` da instalação, já que não usamos `next/image`, e conferir que o build e a Vercel continuam funcionando.
2. Manter e declarar: o `sharp` é Apache-2.0, e a libvips é um binário opcional ligado dinamicamente.
3. Para o `lightningcss`: declarar como ferramenta de desenvolvimento ou trocar o executor de testes.

## Decisão (aplicada em 01/12/2026)
**Opção 1, para os dois pacotes: tirar da instalação.** Nenhum dos dois é usado pelo projeto, e sem eles não sobra nenhuma licença de reciprocidade na árvore de dependências.

### Como
- Dois pacotes vazios dentro do repositório, em `vendor/sem-sharp` e `vendor/sem-lightningcss`, com o mesmo nome e a mesma versão dos originais (`sharp` 0.35.6 e `lightningcss` 1.33.0), registrados como pacotes locais em `workspaces`, no `package.json` da raiz.
- O npm resolve o pedido do `next` (por `sharp`) e o do `vite` (por `lightningcss`) para esses pacotes locais. Os originais, os binários da libvips e os binários do lightningcss deixam de ser instalados, em qualquer sistema.
- Se algum código chamar um dos dois, o substituto lança um erro que explica o motivo e aponta para este ADR.
- Tentativa descartada: `overrides` com `file:`. O npm resolve o caminho relativo a partir do pacote que pede a dependência, e o resultado é um atalho quebrado.

### Conferido em 01/12, no Linux
- `npx license-checker --summary`: nenhum pacote LGPL nem MPL (antes: 1 LGPL e 2 MPL).
- Núcleo 561 de 561, site 98 de 98, typecheck dos três pacotes.
- `next build` e `next start`: página inicial, `/cota`, `/provar` e `/verificar` respondem; nenhum erro sobre `sharp` no registro do servidor.
- Ciclo do comprovante num navegador sem janela: 36 de 36.

- **Na Vercel (01/12):** o primeiro deploy, com a pasta raiz `web/`, instalou e fez o build, e a demo publicada passou no ciclo do comprovante (36 de 36). A mesma instalação, refeita num clone limpo do GitHub com `npm install` dentro de `web/` (o que a Vercel faz), pôs `node_modules/sharp` e `node_modules/lightningcss` apontando para os pacotes vazios de `vendor/`, sem nenhum `@img/sharp-libvips`. O log de instalação de dentro da Vercel não foi lido.

### Não conferido
- macOS e Windows.

### Como desfazer
Tirar `vendor/sem-sharp` e `vendor/sem-lightningcss` de `workspaces`, no `package.json` da raiz, apagar a pasta `vendor/` e rodar `npm install`. Volta a opção 2 (manter e declarar).

### Risco conhecido
O projeto não usa `next/image`. Se alguém passar a usar, a otimização de imagens do Next vai falhar, porque depende do `sharp`. Nesse caso: `images: { unoptimized: true }` no `next.config.ts`, ou desfazer esta decisão.
