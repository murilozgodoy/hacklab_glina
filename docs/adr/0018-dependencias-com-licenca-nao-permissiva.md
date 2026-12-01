# ADR 0018: Dependências indiretas com licença não permissiva

- **Situação:** Aberta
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

## Decisão
A tomar pelo time.
