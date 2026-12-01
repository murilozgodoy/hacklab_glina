# ADR 0009: Núcleo único em TypeScript, sem Python

- **Situação:** Decidida pelo Nader, falta o ok do time
- **Data:** 30/11/2026
- **Quem:** Nader
- **No CLAUDE.md:** seção 5.0

## Contexto
A árvore precisa do Poseidon2 do `bb.js`, que é JavaScript. O site já lê eventos ao vivo. Com um indexador em Python, a reconstrução de saldos, as anomalias e o tradutor existiriam duas vezes e iam divergir na frente da banca.

## Decisão
- Três linguagens: Solidity (contratos), Noir (circuito) e TypeScript (todo o resto).
- O pacote `nucleo/` (TypeScript puro, sem React) é usado pelos scripts e pelo site.

## Alternativa descartada
Indexador em Python, com o site lendo só o `cache.json`: perde a leitura ao vivo que o nível Médio pede e mantém o Poseidon2 em duas linguagens.

## Consequências
- Quem é de Python escreve TypeScript. As funções do núcleo são pequenas e puras, e os testes vêm primeiro.
- A "conferência à vista" passa a custar quase nada.
