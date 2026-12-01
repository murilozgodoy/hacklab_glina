# ADR 0003: Casos de uso do comprovante, com aluguel e financiamento à frente

- **Situação:** Aceita (substitui a decisão anterior pelo investidor qualificado)
- **Data:** 30/11/2026
- **Quem:** proposta do Murilo, aceita pelo Nader
- **No CLAUDE.md:** seção 4.3

## Contexto
A primeira versão punha o investidor qualificado (Resolução CVM 30/2021) como caso principal. Mas a regra da CVM pede uma autodeclaração por escrito, não um extrato, e a banca pode perguntar "quem precisa disso?".

## Decisão
- **Casos principais:** aluguel (exemplo da demo: "tem pelo menos R$ 60 mil") e financiamento (reserva para a entrada).
- **Caso complementar:** garantia de empréstimo.
- **Caso secundário:** investidor qualificado, em uma frase no vídeo, sempre como "mais de R$ 1 milhão" e como reforço da autodeclaração.
- **Patrimônio, não renda.** Nunca escrever "comprovar renda".
- Não usar contador, IR ou herdeiro como exemplo: a Receita e o inventário precisam do valor exato.

## Consequências
- O vídeo e a demo abrem pelo aluguel.
- O `motivo` do pedido aceita `ALUGUEL`, `FINANCIAMENTO`, `EMPRESTIMO` e `INVESTIDOR_QUALIFICADO`.
