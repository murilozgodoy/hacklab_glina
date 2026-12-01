// Circuito do comprovante (seção 6.3 do CLAUDE.md). Dono: pessoa B.
//
// Privado: segredo, saldo, indice, caminho[8]
// Público: raiz, minimo, desafio
// Saída pública: nullifier
//
// Restrições a implementar:
//   1. impressao = Poseidon2(DOM_IMPRESSAO, segredo)
//   2. folha = Poseidon2(impressao, saldo), e a folha com caminho e indice chega na raiz
//   3. saldo >= minimo, comparado como inteiro (u64)
//   4. nullifier = Poseidon2(DOM_NULLIFIER, segredo, desafio)
//
// Primeiro passo: teste de vetor cruzado com circuits/vetores.json (seção 5.2).

fn main() {}
