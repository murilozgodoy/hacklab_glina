# ADR 0004: Posse provada pelo cadeado, com código de pedido e nullifier

- **Situação:** Aceita (o código numérico do motivo ainda é proposta)
- **Data:** 30/11/2026
- **Quem:** time
- **No CLAUDE.md:** seções 4.4, 6.3 e 11

## Contexto
Os saldos são públicos. Se o comprovante usasse só a carteira, qualquer pessoa poderia comprovar o saldo de outra.

## Decisão
- Cada investidor tem um **cadeado**: um `segredo` guardado no aparelho e a `impressao = Poseidon2(DOM_IMPRESSAO, segredo)` registrada on-chain pela própria carteira.
- A foto diária lista "cadeado → saldo". Só a raiz da árvore vai on-chain.
- O comprovante é amarrado a um **código de pedido** (`desafio`) gerado por quem pede. O `nullifier = Poseidon2(DOM_NULLIFIER, segredo, desafio)` mostra repetição dentro do mesmo pedido.
- *Proposta:* o motivo entra no `desafio` como número (`ALUGUEL=1`, `FINANCIAMENTO=2`, `EMPRESTIMO=3`, `INVESTIDOR_QUALIFICADO=4`). Já está em `nucleo/src/constantes.ts`.

## Alternativa descartada
**Carta assinada pela gestora.** Ela depende de a gestora estar disponível, revela à gestora quem pediu e para quê, e exige confiar na assinatura. A carta virou o **plano B**: se o ZK não fechar até terça às 23h, o servidor, no papel da gestora, assina um atestado EIP-712, sem privacidade, e isso é dito na tela.

## Consequências
- Teste principal: quem sabe a carteira, a impressão e o saldo, mas não o segredo, não consegue comprovar.
- **Limitação declarada:** o comprovante não é ligado à pessoa. Nunca escrever "não serve para outra pessoa".
