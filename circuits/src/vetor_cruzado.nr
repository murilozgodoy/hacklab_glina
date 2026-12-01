// Teste de vetor cruzado TypeScript × Noir (seção 5.2 do CLAUDE.md, ADRs 0010 e 0022).
// Só testes: usa as funções do main.nr (hash2, impressao, folha, nullifier, raiz_pelo_caminho)
// e recalcula cada número a partir das entradas, para comparar com o que o bb.js calculou
// (circuits/src/vetores.nr, gerado por scripts/gerar-vetores.ts).

use crate::{folha, hash2, impressao, nullifier, raiz_pelo_caminho};
use crate::constantes::PROFUNDIDADE;
use crate::vetores;
use poseidon::poseidon2::Poseidon2;

#[test]
fn referencia_publicada_pelo_bbjs() {
    // Valor do snapshot do próprio bb.js 6.0.0: Poseidon2(4, 8). Referência externa, não gerada por nós.
    assert(hash2(4, 8) == 0x2bcaeb6d58bb38baf753d58c3c96618fea82163345295eb40e88344eeb0ce2a1);
}

#[test]
fn poseidon2_de_1_e_2() {
    assert(hash2(1, 2) == vetores::P2_1_2);
}

#[test]
fn poseidon2_de_5_entradas_forma_do_desafio() {
    assert(Poseidon2::hash(vetores::P2_5_ENTRADAS, 5) == vetores::P2_5_SAIDA);
}

#[test]
fn impressao_de_um_segredo_fixo() {
    assert(impressao(vetores::IMPRESSAO_SEGREDO) == vetores::IMPRESSAO_SAIDA);
}

#[test]
fn folha_fixa() {
    assert(folha(vetores::FOLHA_IMPRESSAO, vetores::FOLHA_SALDO) == vetores::FOLHA_SAIDA);
}

#[test]
fn nullifier_fixo() {
    assert(nullifier(vetores::NULLIFIER_SEGREDO, vetores::NULLIFIER_DESAFIO) == vetores::NULLIFIER_SAIDA);
}

#[test]
fn raiz_da_arvore_vazia() {
    let mut z: Field = 0;
    for _ in 0..PROFUNDIDADE {
        z = hash2(z, z);
    }
    assert(z == vetores::RAIZ_VAZIA);
}

#[test]
fn raiz_da_arvore_com_3_folhas_montada_inteira() {
    // Do segredo até a raiz, sem usar nenhum número intermediário do TypeScript.
    let mut nivel: [Field; 256] = [0; 256];
    for i in 0..3 {
        let imp = impressao(vetores::ARVORE3_SEGREDOS[i]);
        assert(imp == vetores::ARVORE3_IMPRESSOES[i]);
        nivel[i] = folha(imp, vetores::ARVORE3_SALDOS[i]);
    }
    let mut tamanho: u32 = 256;
    for _ in 0..PROFUNDIDADE {
        tamanho = tamanho / 2;
        for i in 0..128 {
            if i < tamanho {
                nivel[i] = hash2(nivel[2 * i], nivel[2 * i + 1]);
            }
        }
    }
    assert(nivel[0] == vetores::ARVORE3_RAIZ);
}

#[test]
fn caminho_da_folha_2_chega_na_raiz() {
    let f = folha(vetores::ARVORE3_IMPRESSOES[2], vetores::ARVORE3_SALDOS[2]);
    assert(f == vetores::FOLHA2_FOLHA);
    let r = raiz_pelo_caminho(f, vetores::FOLHA2_INDICE, vetores::FOLHA2_CAMINHO);
    assert(r == vetores::ARVORE3_RAIZ);
}

#[test]
fn indice_com_bits_invertidos_nao_chega_na_raiz() {
    // 2 = 0b00000010; com a ordem dos bits invertida seria 0b01000000 = 64.
    let r = raiz_pelo_caminho(vetores::FOLHA2_FOLHA, 64, vetores::FOLHA2_CAMINHO);
    assert(r != vetores::ARVORE3_RAIZ);
}

#[test]
fn saldo_alterado_nao_chega_na_raiz() {
    let f = folha(vetores::ARVORE3_IMPRESSOES[2], vetores::ARVORE3_SALDOS[2] + 1);
    let r = raiz_pelo_caminho(f, vetores::FOLHA2_INDICE, vetores::FOLHA2_CAMINHO);
    assert(r != vetores::ARVORE3_RAIZ);
}
