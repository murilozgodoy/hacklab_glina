// Testes do circuito (seção 8, itens 4, 5 e 6 do CLAUDE.md).
// A árvore é montada aqui de forma independente, nível por nível,
// e não com a função do circuito que sobe pelo caminho.

use crate::{folha, hash2, impressao, main, nullifier};
use crate::constantes::PROFUNDIDADE;

// Três cadeados nas posições 0, 1 e 2. O resto da árvore é zero.
global SEGREDOS: [Field; 3] = [111, 222, 333];
global SALDOS: [u64; 3] = [150_000_000, 30_000_000, 1_200_000_000]; // 150, 30 e 1.200 cotas
global MINIMO_60MIL: u64 = 1_176_470_589; // R$ 60 mil com cota a US$ 10,20 e câmbio R$ 5,00 (seção 6.3)
global DESAFIO: Field = 777;

// Raízes de subárvores vazias: z[0] = 0, z[k+1] = H(z[k], z[k]).
fn zeros() -> [Field; 9] {
    let mut z = [0; 9];
    for k in 0..PROFUNDIDADE {
        z[k + 1] = hash2(z[k], z[k]);
    }
    z
}

fn folhas() -> [Field; 3] {
    let mut f = [0; 3];
    for i in 0..3 {
        f[i] = folha(impressao(SEGREDOS[i]), SALDOS[i]);
    }
    f
}

// Raiz calculada de baixo para cima com as folhas [L0, L1, L2, 0, 0, ...].
fn raiz_esperada() -> Field {
    let f = folhas();
    let z = zeros();
    let n0 = hash2(f[0], f[1]);
    let n1 = hash2(f[2], 0);
    let mut r = hash2(n0, n1);
    for k in 2..PROFUNDIDADE {
        r = hash2(r, z[k]);
    }
    r
}

fn caminho_da_folha_2() -> [Field; 8] {
    let f = folhas();
    let z = zeros();
    let mut c = [0; 8];
    c[0] = 0; // irmã da posição 2 é a posição 3, vazia
    c[1] = hash2(f[0], f[1]);
    for k in 2..PROFUNDIDADE {
        c[k] = z[k];
    }
    c
}

fn caminho_da_folha_0() -> [Field; 8] {
    let f = folhas();
    let z = zeros();
    let mut c = [0; 8];
    c[0] = f[1];
    c[1] = hash2(f[2], 0);
    for k in 2..PROFUNDIDADE {
        c[k] = z[k];
    }
    c
}

// ---------- Comprovantes válidos ----------

#[test]
fn valido_folha_2_e_aceito() {
    let n = main(SEGREDOS[2], SALDOS[2], 2, caminho_da_folha_2(), raiz_esperada(), MINIMO_60MIL, DESAFIO);
    assert(n == nullifier(SEGREDOS[2], DESAFIO));
}

#[test]
fn valido_folha_0_e_aceito() {
    // Folha à esquerda em todos os níveis: cobre o outro lado do bit do índice.
    let _ = main(SEGREDOS[0], SALDOS[0], 0, caminho_da_folha_0(), raiz_esperada(), 1, DESAFIO);
}

#[test]
fn saldo_igual_ao_minimo_e_aceito() {
    let _ = main(SEGREDOS[2], SALDOS[2], 2, caminho_da_folha_2(), raiz_esperada(), SALDOS[2], DESAFIO);
}

// ---------- Comprovantes que precisam ser recusados ----------

#[test(should_fail_with = "saldo abaixo do minimo")]
fn saldo_uma_unidade_abaixo_do_minimo_e_recusado() {
    let _ = main(SEGREDOS[2], SALDOS[2], 2, caminho_da_folha_2(), raiz_esperada(), SALDOS[2] + 1, DESAFIO);
}

#[test(should_fail_with = "saldo abaixo do minimo")]
fn saldo_menor_que_60_mil_e_recusado() {
    // 150 cotas não chegam a R$ 60 mil.
    let _ = main(SEGREDOS[0], SALDOS[0], 0, caminho_da_folha_0(), raiz_esperada(), MINIMO_60MIL, DESAFIO);
}

#[test(should_fail_with = "cadeado fora da foto")]
fn segredo_errado_e_recusado() {
    let _ = main(999, SALDOS[2], 2, caminho_da_folha_2(), raiz_esperada(), MINIMO_60MIL, DESAFIO);
}

// Teste principal do cadeado: o atacante sabe a carteira, a impressão (pública
// no contrato), o saldo, a posição e o caminho (públicos na foto). Só não sabe o segredo.
#[test(should_fail_with = "cadeado fora da foto")]
fn sabe_tudo_menos_o_segredo_e_recusado() {
    let impressao_publica = impressao(SEGREDOS[2]);
    let _ = main(impressao_publica, SALDOS[2], 2, caminho_da_folha_2(), raiz_esperada(), MINIMO_60MIL, DESAFIO);
}

#[test(should_fail_with = "cadeado fora da foto")]
fn saldo_declarado_maior_que_o_da_foto_e_recusado() {
    let _ = main(SEGREDOS[2], SALDOS[2] + 1, 2, caminho_da_folha_2(), raiz_esperada(), MINIMO_60MIL, DESAFIO);
}

#[test(should_fail_with = "cadeado fora da foto")]
fn raiz_de_outra_foto_e_recusada() {
    let _ = main(SEGREDOS[2], SALDOS[2], 2, caminho_da_folha_2(), raiz_esperada() + 1, MINIMO_60MIL, DESAFIO);
}

#[test(should_fail_with = "cadeado fora da foto")]
fn caminho_adulterado_e_recusado() {
    let mut c = caminho_da_folha_2();
    c[3] = c[3] + 1;
    let _ = main(SEGREDOS[2], SALDOS[2], 2, c, raiz_esperada(), MINIMO_60MIL, DESAFIO);
}

#[test(should_fail_with = "cadeado fora da foto")]
fn indice_adulterado_e_recusado() {
    let _ = main(SEGREDOS[2], SALDOS[2], 3, caminho_da_folha_2(), raiz_esperada(), MINIMO_60MIL, DESAFIO);
}

// ---------- Nullifier (seção 8, item 6) ----------

#[test]
fn nullifier_e_deterministico() {
    assert(nullifier(SEGREDOS[2], DESAFIO) == nullifier(SEGREDOS[2], DESAFIO));
}

#[test]
fn nullifier_muda_com_o_codigo_de_pedido() {
    assert(nullifier(SEGREDOS[2], DESAFIO) != nullifier(SEGREDOS[2], DESAFIO + 1));
}

#[test]
fn nullifier_muda_com_o_segredo() {
    assert(nullifier(SEGREDOS[1], DESAFIO) != nullifier(SEGREDOS[2], DESAFIO));
}

#[test]
fn impressao_e_nullifier_usam_dominios_diferentes() {
    // Sem domínios, H(segredo, x) poderia coincidir entre os dois usos.
    assert(impressao(SEGREDOS[2]) != nullifier(SEGREDOS[2], 1));
}
