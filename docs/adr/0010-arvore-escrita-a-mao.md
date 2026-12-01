# ADR 0010: Árvore de Merkle escrita à mão, com teste de vetor cruzado

- **Situação:** Decidida pelo Nader, falta o ok do time
- **Data:** 30/11/2026
- **Quem:** Nader
- **No CLAUDE.md:** seção 5.2 (Árvore)

## Contexto
O `@zk-kit/lean-imt` não completa a árvore com zeros e sobe o nó sozinho quando falta o irmão, mas o circuito espera um `caminho[8]` completo. As raízes não bateriam. O maior risco do ZK é o Poseidon2 do TypeScript diferir do Poseidon2 do Noir.

## Decisão
- Profundidade fixa 8 (256 posições). Posição vazia = 0. As folhas ficam ordenadas por `impressao`. Nó interno = `Poseidon2(esquerda, direita)`.
- Sem biblioteca de árvore.
- **Primeiro teste do ZK:** o `circuits/vetores.json` traz casos fixos, conferidos pelo `nucleo/` e pelo `nargo test`.
- `DOM_IMPRESSAO` e `DOM_NULLIFIER` ficam num arquivo único, gerado por script para os dois lados.

## Consequências
- Mais de 256 cadeados não cabe: o snapshot recusa e avisa.
- As versões ficam travadas juntas (ADR 0017).
