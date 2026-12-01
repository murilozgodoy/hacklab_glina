# ADR 0006: Valor em reais pelo contrato ValorCota

- **Situação:** Aceita (a versaoValor no pedido ainda é proposta)
- **Data:** 30/11/2026
- **Quem:** time; versaoValor proposta pelo Murilo
- **No CLAUDE.md:** seções 4.5 e 6.3

## Contexto
O comprovante é pedido em reais, mas o circuito trabalha em cotas.

## Decisão
- O contrato `ValorCota` publica, por snapshot, o preço da cota em dólar e o câmbio, com 6 casas. Correções ganham uma nova `versao` e o histórico nunca é apagado.
- A conversão acontece fora do circuito, com `BigInt` e **arredondando para cima**:
  `minimo = teto(valorBRL6 × 10^12 ÷ (precoCotaUSD6 × cambioBRLporUSD6))`.
- Quem verifica recalcula o mínimo sozinho e só aceita se for igual.
- *Proposta:* o pedido guarda a `versaoValor`, para que uma correção de preço posterior não derrube um comprovante honesto.

## Consequências
- Preço e câmbio são fictícios e declarados assim. Levam o selo 🟡 (ADR 0014).
- Para investidor qualificado, soma-se 1 unidade ao mínimo ("mais de").
