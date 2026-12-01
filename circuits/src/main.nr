// Circuito do comprovante de patrimônio mínimo (seção 6.3 do CLAUDE.md). Dono: B (Nader).
//
// Prova: "conheço o segredo de um cadeado que está na foto com saldo >= minimo",
// sem revelar qual cadeado, qual saldo nem qual posição.
//
// Privado: segredo, saldo, indice, caminho[8]
// Público: raiz, minimo, desafio
// Saída pública: nullifier

mod constantes;
mod testes;
mod vetor_cruzado;
mod vetores;

use constantes::{DOM_IMPRESSAO, DOM_NULLIFIER, PROFUNDIDADE};
use poseidon::poseidon2::Poseidon2;

pub fn hash2(a: Field, b: Field) -> Field {
    Poseidon2::hash([a, b], 2)
}

/// impressao = Poseidon2(DOM_IMPRESSAO, segredo). É o que fica registrado no contrato.
pub fn impressao(segredo: Field) -> Field {
    hash2(DOM_IMPRESSAO, segredo)
}

/// folha = Poseidon2(impressao, saldo). O saldo é u64: a conversão para Field não dá a volta.
pub fn folha(impressao: Field, saldo: u64) -> Field {
    hash2(impressao, saldo as Field)
}

/// nullifier = Poseidon2(DOM_NULLIFIER, segredo, desafio).
pub fn nullifier(segredo: Field, desafio: Field) -> Field {
    Poseidon2::hash([DOM_NULLIFIER, segredo, desafio], 3)
}

/// Sobe da folha até a raiz. No nível k, o bit k do índice diz se o nó atual
/// está à direita (1) ou à esquerda (0) (seção 5.2, Árvore).
pub fn raiz_pelo_caminho(folha: Field, indice: u8, caminho: [Field; 8]) -> Field {
    let mut atual = folha;
    for k in 0..PROFUNDIDADE {
        let a_direita = ((indice >> (k as u8)) & 1) == 1;
        // Escolhe a ordem e faz UM hash por nível. Com o hash dentro do if/else,
        // o circuito calculava os dois lados em todos os níveis (achado da revisão do Gabriel).
        let (esquerda, direita) = if a_direita {
            (caminho[k], atual)
        } else {
            (atual, caminho[k])
        };
        atual = hash2(esquerda, direita);
    }
    atual
}

fn main(
    segredo: Field,
    saldo: u64,
    indice: u8,
    caminho: [Field; 8],
    raiz: pub Field,
    minimo: pub u64,
    desafio: pub Field,
) -> pub Field {
    // 1 e 2: o segredo abre um cadeado que está na foto com este saldo.
    let f = folha(impressao(segredo), saldo);
    assert(raiz_pelo_caminho(f, indice, caminho) == raiz, "cadeado fora da foto");

    // 3: comparação como inteiro (u64), nunca no campo.
    assert(saldo >= minimo, "saldo abaixo do minimo");

    // 4: amarra o comprovante ao código de pedido.
    nullifier(segredo, desafio)
}
