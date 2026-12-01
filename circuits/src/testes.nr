// Testes do circuito (seção 8, itens 4, 5 e 6 do CLAUDE.md).
// A árvore é montada aqui de forma independente, nível por nível,
// e não com a função do circuito que sobe pelo caminho.

use crate::{folha, hash2, impressao, main, nullifier};
use crate::constantes::{DOM_IMPRESSAO, DOM_NULLIFIER, PROFUNDIDADE};
use crate::vetores;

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
fn mesmo_segredo_e_mesmo_codigo_dao_o_mesmo_nullifier_em_comprovantes_diferentes() {
    // Dois comprovantes do mesmo cadeado para o mesmo pedido, com mínimos diferentes:
    // o nullifier é o mesmo, e é por isso que a repetição aparece para quem verifica.
    let a = main(SEGREDOS[2], SALDOS[2], 2, caminho_da_folha_2(), raiz_esperada(), MINIMO_60MIL, DESAFIO);
    let b = main(SEGREDOS[2], SALDOS[2], 2, caminho_da_folha_2(), raiz_esperada(), 1, DESAFIO);
    assert(a == b);
    assert(a == nullifier(SEGREDOS[2], DESAFIO));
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
fn dominios_de_impressao_e_nullifier_sao_diferentes() {
    // Compara as constantes, e não impressao() com nullifier(): um é hash de 2 entradas e o outro
    // de 3, então seriam diferentes mesmo com os domínios iguais (achado da revisão de 30/11).
    assert(DOM_IMPRESSAO != DOM_NULLIFIER);
    assert(hash2(DOM_IMPRESSAO, SEGREDOS[2]) != hash2(DOM_NULLIFIER, SEGREDOS[2]));
    assert(impressao(SEGREDOS[2]) == hash2(DOM_IMPRESSAO, SEGREDOS[2]));
}

// ---------- Prova inteira com números do TypeScript ----------

#[test]
fn prova_inteira_com_raiz_e_caminho_calculados_no_typescript() {
    // Segredo, saldo, caminho e raiz vêm de vetores.nr (bb.js). Nada é calculado aqui com as
    // funções do circuito: se o hash dos dois lados divergir, é "cadeado fora da foto".
    let n = main(
        vetores::ARVORE3_SEGREDOS[2],
        vetores::ARVORE3_SALDOS[2],
        vetores::FOLHA2_INDICE,
        vetores::FOLHA2_CAMINHO,
        vetores::ARVORE3_RAIZ,
        vetores::ARVORE3_SALDOS[2],
        vetores::NULLIFIER_DESAFIO,
    );
    assert(n == nullifier(vetores::ARVORE3_SEGREDOS[2], vetores::NULLIFIER_DESAFIO));
}

// ---------- Árvore cheia: 256 cadeados (achado da revisão de 30/11) ----------
// Os testes acima só usam as posições 0, 2 e 3 e valores abaixo de 2^32. Um circuito que
// ignorasse os bits altos do índice, ou comparasse saldo e mínimo em 32 bits, passava em todos.

global U64_MAX: u64 = 18446744073709551615; // 2^64 - 1
global DOIS_A_63: u64 = 9223372036854775808;
global MINIMO_1_MILHAO: u64 = 19_607_843_138; // R$ 1 milhão (seção 4.5): acima de 2^32 = 4.294.967.296

fn segredo_de(i: u32) -> Field {
    if i == 255 {
        0 - 1 // maior valor do campo: p - 1
    } else {
        1000 + i as Field
    }
}

fn saldo_de(i: u32) -> u64 {
    if i == 255 {
        U64_MAX
    } else if i == 170 {
        DOIS_A_63
    } else if i == 128 {
        0
    } else if i == 100 {
        2_500_000_000 // 2.500 cotas
    } else if i == 101 {
        20_000_000_000 // 20.000 cotas
    } else {
        (i as u64) * 1_000_000 // i cotas
    }
}

// niveis[k] ocupa as primeiras 256 >> k posições. Montada nível por nível, sem raiz_pelo_caminho.
fn arvore_cheia() -> [[Field; 256]; 9] {
    let mut niveis = [[0; 256]; 9];
    for i in 0..256 {
        niveis[0][i] = folha(impressao(segredo_de(i)), saldo_de(i));
    }
    let mut largura = 256;
    for k in 0..8 {
        largura = largura / 2;
        for i in 0..largura {
            niveis[k + 1][i] = hash2(niveis[k][2 * i], niveis[k][2 * i + 1]);
        }
    }
    niveis
}

fn caminho_de(niveis: [[Field; 256]; 9], indice: u32) -> [Field; 8] {
    let mut c = [0; 8];
    let mut i = indice;
    for k in 0..8 {
        c[k] = niveis[k][i ^ 1];
        i = i / 2;
    }
    c
}

#[test]
fn honesto_em_todas_as_256_posicoes_e_aceito() {
    let t = arvore_cheia();
    let raiz = t[8][0];
    for i in 0..256 {
        let n = main(segredo_de(i), saldo_de(i), i as u8, caminho_de(t, i), raiz, saldo_de(i), 5);
        assert(n == nullifier(segredo_de(i), 5));
    }
}

#[test(should_fail_with = "cadeado fora da foto")]
fn indice_com_o_bit_mais_alto_trocado_e_recusado() {
    // Posição 85 (0b01010101) apresentada como 213 (0b11010101): só o bit 7 muda.
    let t = arvore_cheia();
    let _ = main(segredo_de(85), saldo_de(85), 213, caminho_de(t, 85), t[8][0], 1, 1);
}

#[test(should_fail_with = "cadeado fora da foto")]
fn caminho_da_vizinha_e_recusado() {
    let t = arvore_cheia();
    let _ = main(segredo_de(254), saldo_de(254), 254, caminho_de(t, 255), t[8][0], 1, 1);
}

// ---------- Valores acima de 2^32 ----------

#[test(should_fail_with = "saldo abaixo do minimo")]
fn saldo_de_2500_cotas_nao_comprova_1_milhao() {
    // 2.500.000.000 unidades. Em 32 bits o mínimo viraria 2.427.973.954 e o comprovante passaria.
    let t = arvore_cheia();
    let _ = main(segredo_de(100), saldo_de(100), 100, caminho_de(t, 100), t[8][0], MINIMO_1_MILHAO, 1);
}

#[test]
fn saldo_de_20_mil_cotas_comprova_1_milhao() {
    let t = arvore_cheia();
    let _ = main(segredo_de(101), saldo_de(101), 101, caminho_de(t, 101), t[8][0], MINIMO_1_MILHAO, 1);
}

#[test(should_fail_with = "saldo abaixo do minimo")]
fn minimo_logo_acima_de_2_elevado_a_32_e_recusado_para_saldo_pequeno() {
    // 254 cotas contra um mínimo de 2^32 + 1, que em 32 bits viraria 1.
    let t = arvore_cheia();
    let _ = main(segredo_de(254), saldo_de(254), 254, caminho_de(t, 254), t[8][0], 4_294_967_297, 1);
}

// ---------- Limites de u64 ----------

#[test]
fn limites_de_u64_honestos_sao_aceitos() {
    let t = arvore_cheia();
    let raiz = t[8][0];
    // saldo = mínimo = 2^64 - 1, com segredo e desafio no maior valor do campo (p - 1)
    let _ = main(segredo_de(255), U64_MAX, 255, caminho_de(t, 255), raiz, U64_MAX, 0 - 1);
    // mínimo 0 e desafio 0
    let _ = main(segredo_de(255), U64_MAX, 255, caminho_de(t, 255), raiz, 0, 0);
    // saldo 0 com mínimo 0
    let _ = main(segredo_de(128), 0, 128, caminho_de(t, 128), raiz, 0, 1);
    // 2^63: o bit mais alto ligado
    let _ = main(segredo_de(170), DOIS_A_63, 170, caminho_de(t, 170), raiz, DOIS_A_63, 1);
}

#[test(should_fail_with = "saldo abaixo do minimo")]
fn dois_elevado_a_63_com_minimo_uma_unidade_acima_e_recusado() {
    let t = arvore_cheia();
    let _ = main(segredo_de(170), DOIS_A_63, 170, caminho_de(t, 170), t[8][0], DOIS_A_63 + 1, 1);
}

#[test(should_fail_with = "saldo abaixo do minimo")]
fn saldo_uma_unidade_abaixo_do_maximo_de_u64_e_recusado() {
    // A posição 254 tem 254 cotas; o mínimo pedido é o maior u64.
    let t = arvore_cheia();
    let _ = main(segredo_de(254), saldo_de(254), 254, caminho_de(t, 254), t[8][0], U64_MAX, 1);
}

#[test(should_fail_with = "saldo abaixo do minimo")]
fn saldo_zero_com_minimo_um_e_recusado() {
    let t = arvore_cheia();
    let _ = main(segredo_de(128), 0, 128, caminho_de(t, 128), t[8][0], 1, 1);
}

#[test(should_fail_with = "cadeado fora da foto")]
fn saldo_declarado_no_maximo_de_u64_e_recusado() {
    let t = arvore_cheia();
    let _ = main(segredo_de(254), U64_MAX, 254, caminho_de(t, 254), t[8][0], U64_MAX, 1);
}

// ---------- Posição vazia ----------

#[test(should_fail_with = "cadeado fora da foto")]
fn posicao_vazia_nao_abre_com_segredo_zero_e_saldo_zero() {
    // Posição 3 da árvore de 3 folhas: vazia (folha = 0). A irmã dela é a posição 2.
    let mut c = caminho_da_folha_2();
    c[0] = folhas()[2];
    let _ = main(0, 0, 3, c, raiz_esperada(), 0, DESAFIO);
}

// ---------- Árvore cheia contra o TypeScript (revisão de 01/12) ----------
// O vetor cruzado (vetores.nr) só compara TS e Noir numa árvore de 3 folhas, na posição 2.
// Estes números são os da árvore cheia acima (256 folhas, segredo p - 1, saldos 0, 2^63 e 2^64 - 1).
// nucleo/test/arvore-cheia.test.ts monta a mesma árvore com o bb.js e exige os mesmos números:
// se o caminho do TS errar em bits altos do índice, um dos dois testes quebra.
global ARVORE_CHEIA_RAIZ: Field = 0x1681f8f958b9c3d6f1785494ac0b3ebd0ca8ba281cbde039c45e7acc69d1c6b3;
global ARVORE_CHEIA_CAMINHO_213: [Field; 8] = [
    0x07f5186229e2879857179e8cc7cd4ce3a0de8c976e9670ab6f3987c1a7c4dd88,
    0x2f5ed210112fb1837ff8b92fbcaf052c8f5ec5749519b21760bb0b51dfd2c238,
    0x14e89a30e0cc1ee06779e54f82a659ce4aa0f1adfe00f7b4d4e639b289306b36,
    0x300cf3a90a23ec24aaae0295ac14d17e23b5c98dc9c932009192b1da0d59783c,
    0x231aa31785d3a8ce605b14167764dd33d989b5c73d7d32f4584dcc18f3bcc7c7,
    0x15dfd2595ba4c0cac303217a6e8d793b6b1a84420b67a4fa7124e9d7f57f8557,
    0x1f432762a5f9bb0968c2ba58974f33de7873a01a8f9c053327185813f07c955f,
    0x2db6be31152537d5f2e2113ed0de1f05107dd98a554050f90e808f8d80ab2480,
];

#[test]
fn arvore_cheia_tem_a_raiz_e_o_caminho_do_typescript() {
    let t = arvore_cheia();
    assert(t[8][0] == ARVORE_CHEIA_RAIZ);
    assert(caminho_de(t, 213) == ARVORE_CHEIA_CAMINHO_213);
    // E o circuito aceita a posição 213 com o caminho que veio do TS.
    let _ = main(segredo_de(213), saldo_de(213), 213, ARVORE_CHEIA_CAMINHO_213, ARVORE_CHEIA_RAIZ, 1, 1);
}
