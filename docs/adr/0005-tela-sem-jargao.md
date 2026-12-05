# ADR 0005: Tela principal sem jargão técnico

- **Situação:** Aceita
- **Data:** 30/11/2026
- **Quem:** time
- **No CLAUDE.md:** seção 4.2

## Contexto
O D-5 pede um extrato em português simples para o investidor comum, que não conhece blockchain (a Maria é o exemplo usado na demo). Uma demo técnica pareceria fuga do enunciado.

## Decisão
- Palavras proibidas na tela principal: "zero-knowledge", "ZK", "Merkle", "prova", "hash", "nullifier", "circuito", "token", "wallet". No lugar: "comprovante", "confirmado", "cotas".
- Detalhes técnicos só em "Como isso funciona?", que abre ao clicar.
- Quem recebe o comprovante vê uma frase: "✓ Confirmado: tem pelo menos R$ 60 mil em cotas em 30/11/2026. Motivo: aluguel."
- Bloco fixo "O que este comprovante não mostra".
- Celular primeiro.

## Consequências
- O teste com 5 pessoas acima de 50 anos mede se a tela funciona.
