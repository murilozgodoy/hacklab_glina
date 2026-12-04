# ADR 0012: Sem servidor próprio para pedidos e comprovantes

- **Situação:** Aceita e implementada
- **Data:** 30/11/2026
- **Quem:** Murilo
- **No CLAUDE.md:** seção 4.6

## Contexto
Um servidor próprio poderia cair entre 05 e 07/12, durante a avaliação. Ele também enfraqueceria a promessa de privacidade.

## Decisão proposta
- O pedido e a lista de nullifiers já vistos ficam no navegador de quem verifica (`localStorage`, com `try/catch`).
- O comprovante viaja no fragmento da URL (`#...`), que nunca vai ao servidor. Também há as opções "copiar" e "baixar arquivo".
- Modo demonstração: "fazer as duas partes nesta tela".

## Consequências
- O link fica longo (o comprovante deve passar de 10 KB) e não cabe num QR.
- O ciclo completo precisa rodar sem download, por causa do checklist eliminatório.
