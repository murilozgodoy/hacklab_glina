// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, Vm} from "forge-std/Test.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {Cadeados} from "../src/Cadeados.sol";

/// Testes do Cadeados (seções 4.4, 5.2, 6.1 e 8, item 8, do CLAUDE.md; ADR 0023). Escritos antes do contrato.
///
/// A impressão é um elemento do campo do BN254: de 1 até MODULO - 1. O contrato não calcula Poseidon,
/// então aqui as impressões e as raízes são números quaisquer dentro do campo.
contract CadeadosTest is Test {
    Cadeados internal cadeados;

    address internal admin = makeAddr("admin");
    address internal maria = makeAddr("maria");
    address internal joao = makeAddr("joao");
    address internal pedro = makeAddr("pedro");

    /// Módulo do campo escalar do BN254 (o `Field` do Noir), copiado aqui de propósito: se o contrato
    /// tiver um dígito errado, `test_modulo_e_o_do_bn254` quebra.
    uint256 internal constant MODULO = 21888242871839275222246405745257275088548364400416034343698204186575808495617;

    bytes32 internal constant IMP_A = bytes32(uint256(0xA11CE));
    bytes32 internal constant IMP_B = bytes32(uint256(0xB0B));
    bytes32 internal constant IMP_C = bytes32(uint256(0xC0FFEE));
    bytes32 internal constant RAIZ_1 = bytes32(uint256(0x1111));
    bytes32 internal constant RAIZ_2 = bytes32(uint256(0x2222));

    /// O bloco "agora" nos testes. A raiz precisa apontar para um bloco que já passou.
    uint64 internal constant AGORA = 1000;

    function setUp() public {
        vm.roll(AGORA);
        cadeados = new Cadeados(admin);
    }

    // ------------------------------------------------------------------ básico e interface fixa

    function test_modulo_e_o_do_bn254() public view {
        assertEq(cadeados.MODULO_BN254(), MODULO);
        assertEq(cadeados.MAX_FOLHAS(), 256);
    }

    function test_admin_e_o_papel_padrao_do_openzeppelin() public view {
        assertEq(cadeados.ADMIN(), cadeados.DEFAULT_ADMIN_ROLE());
        assertTrue(cadeados.hasRole(cadeados.ADMIN(), admin));
        assertFalse(cadeados.hasRole(cadeados.ADMIN(), address(this)));
    }

    function test_construtor_recusa_admin_zero() public {
        vm.expectRevert(Cadeados.CarteiraInvalida.selector);
        new Cadeados(address(0));
    }

    /// As assinaturas são a interface fixa da seção 6.1. Se alguém mudar um tipo, o indexador e o site
    /// deixam de achar os eventos; este teste quebra antes.
    function test_assinaturas_iguais_a_secao_6_1() public pure {
        assertEq(Cadeados.CadeadoRegistrado.selector, keccak256("CadeadoRegistrado(address,bytes32)"));
        assertEq(Cadeados.CadeadoTrocado.selector, keccak256("CadeadoTrocado(address,bytes32,bytes32)"));
        assertEq(Cadeados.RaizPublicada.selector, keccak256("RaizPublicada(uint64,bytes32,uint64,uint32)"));
        assertEq(Cadeados.registrar.selector, bytes4(keccak256("registrar(bytes32)")));
        assertEq(Cadeados.trocarCadeado.selector, bytes4(keccak256("trocarCadeado(bytes32)")));
        assertEq(Cadeados.publicarRaiz.selector, bytes4(keccak256("publicarRaiz(uint64,bytes32,uint64,uint32)")));
        assertEq(Cadeados.raizDe.selector, bytes4(keccak256("raizDe(uint64)")));
        assertEq(Cadeados.ultimoSnapshot.selector, bytes4(keccak256("ultimoSnapshot()")));
    }

    /// `raizDe` devolve exatamente (bytes32, uint64, uint32), como o navegador decodifica com `eth_call`.
    function test_raizDe_devolve_tres_palavras_na_ordem_da_secao_6_1() public {
        vm.prank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 3);

        (bool ok, bytes memory ret) = address(cadeados).staticcall(abi.encodeWithSignature("raizDe(uint64)", uint64(1)));
        assertTrue(ok);
        assertEq(ret.length, 96);
        (bytes32 raiz, uint64 bloco, uint32 nFolhas) = abi.decode(ret, (bytes32, uint64, uint32));
        assertEq(raiz, RAIZ_1);
        assertEq(bloco, AGORA - 1);
        assertEq(nFolhas, 3);
    }

    // ------------------------------------------------------------------ registrar

    function test_registrar_guarda_a_impressao_e_emite_evento() public {
        assertEq(cadeados.impressaoDe(maria), bytes32(0));
        assertFalse(cadeados.impressaoUsada(IMP_A));

        vm.expectEmit(true, false, false, true, address(cadeados));
        emit Cadeados.CadeadoRegistrado(maria, IMP_A);
        vm.prank(maria);
        cadeados.registrar(IMP_A);

        assertEq(cadeados.impressaoDe(maria), IMP_A);
        assertTrue(cadeados.impressaoUsada(IMP_A));
    }

    function test_registrar_gera_um_unico_log_com_a_carteira_indexada() public {
        vm.recordLogs();
        vm.prank(maria);
        cadeados.registrar(IMP_A);
        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 1);
        assertEq(logs[0].emitter, address(cadeados));
        assertEq(logs[0].topics.length, 2);
        assertEq(logs[0].topics[0], Cadeados.CadeadoRegistrado.selector);
        assertEq(logs[0].topics[1], bytes32(uint256(uint160(maria))));
        assertEq(abi.decode(logs[0].data, (bytes32)), IMP_A);
    }

    function test_registrar_e_da_propria_carteira() public {
        // Quem chama é quem fica com o cadeado. Nem o ADMIN registra por outra pessoa.
        vm.prank(admin);
        cadeados.registrar(IMP_A);
        assertEq(cadeados.impressaoDe(admin), IMP_A);
        assertEq(cadeados.impressaoDe(maria), bytes32(0));
    }

    function test_registrar_recusa_impressao_zero() public {
        vm.prank(maria);
        vm.expectRevert(Cadeados.ImpressaoZero.selector);
        cadeados.registrar(bytes32(0));
        assertEq(cadeados.impressaoDe(maria), bytes32(0));
    }

    function test_registrar_aceita_um() public {
        vm.prank(maria);
        cadeados.registrar(bytes32(uint256(1)));
        assertEq(cadeados.impressaoDe(maria), bytes32(uint256(1)));
    }

    function test_registrar_aceita_modulo_menos_um() public {
        bytes32 imp = bytes32(MODULO - 1);
        vm.expectEmit(true, false, false, true, address(cadeados));
        emit Cadeados.CadeadoRegistrado(maria, imp);
        vm.prank(maria);
        cadeados.registrar(imp);
        assertEq(cadeados.impressaoDe(maria), imp);
    }

    function test_registrar_recusa_o_modulo() public {
        bytes32 imp = bytes32(MODULO);
        vm.prank(maria);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoForaDoCampo.selector, imp));
        cadeados.registrar(imp);
        assertEq(cadeados.impressaoDe(maria), bytes32(0));
        assertFalse(cadeados.impressaoUsada(imp));
    }

    function test_registrar_recusa_modulo_mais_um_e_o_maximo() public {
        bytes32 logoAcima = bytes32(MODULO + 1);
        bytes32 maximo = bytes32(type(uint256).max);
        vm.prank(maria);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoForaDoCampo.selector, logoAcima));
        cadeados.registrar(logoAcima);
        vm.prank(maria);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoForaDoCampo.selector, maximo));
        cadeados.registrar(maximo);
    }

    function test_registrar_recusa_impressao_de_outra_carteira() public {
        vm.prank(maria);
        cadeados.registrar(IMP_A);

        vm.prank(joao);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoJaUsada.selector, IMP_A));
        cadeados.registrar(IMP_A);
        assertEq(cadeados.impressaoDe(joao), bytes32(0));
        assertEq(cadeados.impressaoDe(maria), IMP_A);
    }

    function test_um_cadeado_por_carteira_com_outra_impressao() public {
        vm.prank(maria);
        cadeados.registrar(IMP_A);

        vm.prank(maria);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.CadeadoJaRegistrado.selector, maria));
        cadeados.registrar(IMP_B);
        assertEq(cadeados.impressaoDe(maria), IMP_A);
        // A tentativa recusada não "queima" a impressão B.
        assertFalse(cadeados.impressaoUsada(IMP_B));
    }

    function test_um_cadeado_por_carteira_com_a_mesma_impressao() public {
        vm.prank(maria);
        cadeados.registrar(IMP_A);

        vm.prank(maria);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.CadeadoJaRegistrado.selector, maria));
        cadeados.registrar(IMP_A);
    }

    /// Quem tem o papel ADMIN é uma carteira comum para os cadeados: um só, como todo mundo.
    function test_admin_tambem_so_tem_um_cadeado() public {
        vm.startPrank(admin);
        cadeados.registrar(IMP_A);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.CadeadoJaRegistrado.selector, admin));
        cadeados.registrar(IMP_B);
        vm.stopPrank();

        assertEq(cadeados.impressaoDe(admin), IMP_A);
        assertFalse(cadeados.impressaoUsada(IMP_B));
    }

    /// O papel ADMIN também não fura as outras regras das impressões.
    function test_admin_segue_as_mesmas_recusas_de_impressao() public {
        vm.prank(maria);
        cadeados.registrar(IMP_A);

        vm.startPrank(admin);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.SemCadeado.selector, admin));
        cadeados.trocarCadeado(IMP_B);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoJaUsada.selector, IMP_A));
        cadeados.registrar(IMP_A);
        vm.expectRevert(Cadeados.ImpressaoZero.selector);
        cadeados.registrar(bytes32(0));
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoForaDoCampo.selector, bytes32(MODULO)));
        cadeados.registrar(bytes32(MODULO));

        cadeados.registrar(IMP_B);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoJaUsada.selector, IMP_A));
        cadeados.trocarCadeado(IMP_A);
        vm.stopPrank();

        assertEq(cadeados.impressaoDe(admin), IMP_B);
        assertEq(cadeados.impressaoDe(maria), IMP_A);
    }

    function test_varias_carteiras_cada_uma_com_seu_cadeado() public {
        vm.prank(maria);
        cadeados.registrar(IMP_A);
        vm.prank(joao);
        cadeados.registrar(IMP_B);
        vm.prank(pedro);
        cadeados.registrar(IMP_C);

        assertEq(cadeados.impressaoDe(maria), IMP_A);
        assertEq(cadeados.impressaoDe(joao), IMP_B);
        assertEq(cadeados.impressaoDe(pedro), IMP_C);
    }

    // ------------------------------------------------------------------ trocarCadeado

    function test_trocar_atualiza_a_impressao_e_emite_evento() public {
        vm.prank(maria);
        cadeados.registrar(IMP_A);

        vm.expectEmit(true, false, false, true, address(cadeados));
        emit Cadeados.CadeadoTrocado(maria, IMP_A, IMP_B);
        vm.prank(maria);
        cadeados.trocarCadeado(IMP_B);

        assertEq(cadeados.impressaoDe(maria), IMP_B);
        // A antiga continua marcada como usada para sempre.
        assertTrue(cadeados.impressaoUsada(IMP_A));
        assertTrue(cadeados.impressaoUsada(IMP_B));
    }

    function test_trocar_gera_um_unico_log() public {
        vm.prank(maria);
        cadeados.registrar(IMP_A);

        vm.recordLogs();
        vm.prank(maria);
        cadeados.trocarCadeado(IMP_B);
        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 1);
        assertEq(logs[0].topics.length, 2);
        assertEq(logs[0].topics[0], Cadeados.CadeadoTrocado.selector);
        assertEq(logs[0].topics[1], bytes32(uint256(uint160(maria))));
        (bytes32 antiga, bytes32 nova) = abi.decode(logs[0].data, (bytes32, bytes32));
        assertEq(antiga, IMP_A);
        assertEq(nova, IMP_B);
    }

    function test_trocar_sem_cadeado_reverte() public {
        vm.prank(maria);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.SemCadeado.selector, maria));
        cadeados.trocarCadeado(IMP_A);
        assertFalse(cadeados.impressaoUsada(IMP_A));
    }

    function test_trocar_recusa_impressao_zero() public {
        vm.prank(maria);
        cadeados.registrar(IMP_A);
        vm.prank(maria);
        vm.expectRevert(Cadeados.ImpressaoZero.selector);
        cadeados.trocarCadeado(bytes32(0));
        assertEq(cadeados.impressaoDe(maria), IMP_A);
    }

    function test_trocar_recusa_o_modulo_e_aceita_modulo_menos_um() public {
        vm.prank(maria);
        cadeados.registrar(IMP_A);

        bytes32 fora = bytes32(MODULO);
        vm.prank(maria);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoForaDoCampo.selector, fora));
        cadeados.trocarCadeado(fora);
        assertEq(cadeados.impressaoDe(maria), IMP_A);

        bytes32 limite = bytes32(MODULO - 1);
        vm.prank(maria);
        cadeados.trocarCadeado(limite);
        assertEq(cadeados.impressaoDe(maria), limite);
    }

    function test_trocar_recusa_a_propria_impressao_atual() public {
        vm.prank(maria);
        cadeados.registrar(IMP_A);
        vm.prank(maria);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoJaUsada.selector, IMP_A));
        cadeados.trocarCadeado(IMP_A);
    }

    function test_trocar_recusa_impressao_de_outra_carteira() public {
        vm.prank(maria);
        cadeados.registrar(IMP_A);
        vm.prank(joao);
        cadeados.registrar(IMP_B);

        vm.prank(joao);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoJaUsada.selector, IMP_A));
        cadeados.trocarCadeado(IMP_A);
        assertEq(cadeados.impressaoDe(joao), IMP_B);
    }

    function test_trocar_nao_volta_para_uma_impressao_antiga() public {
        vm.prank(maria);
        cadeados.registrar(IMP_A);
        vm.prank(maria);
        cadeados.trocarCadeado(IMP_B);

        // A -> B -> A: recusado. Quem roubou o segredo de A não pode ser "reativado".
        vm.prank(maria);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoJaUsada.selector, IMP_A));
        cadeados.trocarCadeado(IMP_A);
        assertEq(cadeados.impressaoDe(maria), IMP_B);
    }

    function test_impressao_antiga_trocada_nao_serve_para_outra_carteira() public {
        vm.prank(maria);
        cadeados.registrar(IMP_A);
        vm.prank(maria);
        cadeados.trocarCadeado(IMP_B);

        vm.prank(joao);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoJaUsada.selector, IMP_A));
        cadeados.registrar(IMP_A);

        vm.prank(pedro);
        cadeados.registrar(IMP_C);
        vm.prank(pedro);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoJaUsada.selector, IMP_A));
        cadeados.trocarCadeado(IMP_A);
    }

    function test_quem_trocou_continua_sem_poder_registrar_de_novo() public {
        vm.prank(maria);
        cadeados.registrar(IMP_A);
        vm.prank(maria);
        cadeados.trocarCadeado(IMP_B);

        vm.prank(maria);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.CadeadoJaRegistrado.selector, maria));
        cadeados.registrar(IMP_C);
    }

    function test_varias_trocas_seguidas() public {
        vm.prank(maria);
        cadeados.registrar(IMP_A);
        vm.prank(maria);
        cadeados.trocarCadeado(IMP_B);

        vm.expectEmit(true, false, false, true, address(cadeados));
        emit Cadeados.CadeadoTrocado(maria, IMP_B, IMP_C);
        vm.prank(maria);
        cadeados.trocarCadeado(IMP_C);

        assertEq(cadeados.impressaoDe(maria), IMP_C);
        assertTrue(cadeados.impressaoUsada(IMP_A));
        assertTrue(cadeados.impressaoUsada(IMP_B));
    }

    // ------------------------------------------------------------------ publicarRaiz e raizDe

    function test_publicar_raiz_guarda_e_emite_evento() public {
        vm.expectEmit(true, false, false, true, address(cadeados));
        emit Cadeados.RaizPublicada(1, RAIZ_1, AGORA - 1, 40);
        vm.prank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 40);

        (bytes32 raiz, uint64 bloco, uint32 nFolhas) = cadeados.raizDe(1);
        assertEq(raiz, RAIZ_1);
        assertEq(bloco, AGORA - 1);
        assertEq(nFolhas, 40);
    }

    function test_publicar_raiz_gera_um_unico_log_com_snapshot_indexado() public {
        vm.recordLogs();
        vm.prank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, 10, 5);
        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 1);
        assertEq(logs[0].topics.length, 2);
        assertEq(logs[0].topics[0], Cadeados.RaizPublicada.selector);
        assertEq(logs[0].topics[1], bytes32(uint256(1)));
        (bytes32 raiz, uint64 bloco, uint32 nFolhas) = abi.decode(logs[0].data, (bytes32, uint64, uint32));
        assertEq(raiz, RAIZ_1);
        assertEq(bloco, 10);
        assertEq(nFolhas, 5);
    }

    function test_so_admin_publica_raiz() public {
        bytes32 papelAdmin = cadeados.ADMIN();
        address[3] memory outros = [maria, joao, address(this)];
        for (uint256 i = 0; i < outros.length; i++) {
            vm.prank(outros[i]);
            vm.expectRevert(
                abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, outros[i], papelAdmin)
            );
            cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 1);
        }
        (bytes32 raiz,,) = cadeados.raizDe(1);
        assertEq(raiz, bytes32(0));
    }

    function test_ter_cadeado_nao_da_direito_de_publicar() public {
        bytes32 papelAdmin = cadeados.ADMIN();
        vm.prank(maria);
        cadeados.registrar(IMP_A);
        vm.prank(maria);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, maria, papelAdmin)
        );
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 1);
    }

    function test_admin_concede_e_revoga_quem_publica() public {
        bytes32 papelAdmin = cadeados.ADMIN();
        vm.prank(admin);
        cadeados.grantRole(papelAdmin, pedro);

        vm.prank(pedro);
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 1);

        vm.prank(admin);
        cadeados.revokeRole(papelAdmin, pedro);
        vm.prank(pedro);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, pedro, papelAdmin)
        );
        cadeados.publicarRaiz(2, RAIZ_2, AGORA - 1, 1);
    }

    function test_nunca_sobrescreve_raiz() public {
        vm.prank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 3);

        // Outra raiz, outro bloco, outro número de folhas: recusado.
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.RaizJaPublicada.selector, uint64(1)));
        cadeados.publicarRaiz(1, RAIZ_2, AGORA - 2, 4);

        // Nem republicar o mesmo valor é aceito: cada foto tem uma publicação só.
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.RaizJaPublicada.selector, uint64(1)));
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 3);

        (bytes32 raiz, uint64 bloco, uint32 nFolhas) = cadeados.raizDe(1);
        assertEq(raiz, RAIZ_1);
        assertEq(bloco, AGORA - 1);
        assertEq(nFolhas, 3);
    }

    function test_fotos_diferentes_sao_independentes() public {
        vm.startPrank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 10, 3);
        cadeados.publicarRaiz(2, RAIZ_2, AGORA - 1, 4);
        vm.stopPrank();

        (bytes32 r1, uint64 b1, uint32 n1) = cadeados.raizDe(1);
        (bytes32 r2, uint64 b2, uint32 n2) = cadeados.raizDe(2);
        assertEq(r1, RAIZ_1);
        assertEq(b1, AGORA - 10);
        assertEq(n1, 3);
        assertEq(r2, RAIZ_2);
        assertEq(b2, AGORA - 1);
        assertEq(n2, 4);
    }

    function test_publicar_recusa_raiz_zero() public {
        vm.prank(admin);
        vm.expectRevert(Cadeados.RaizZero.selector);
        cadeados.publicarRaiz(1, bytes32(0), AGORA - 1, 1);
    }

    function test_publicar_recusa_raiz_fora_do_campo() public {
        bytes32 fora = bytes32(MODULO);
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.RaizForaDoCampo.selector, fora));
        cadeados.publicarRaiz(1, fora, AGORA - 1, 1);

        vm.prank(admin);
        cadeados.publicarRaiz(1, bytes32(MODULO - 1), AGORA - 1, 1);
        (bytes32 raiz,,) = cadeados.raizDe(1);
        assertEq(raiz, bytes32(MODULO - 1));
    }

    /// Não basta recusar o módulo exato: tudo dali para cima está fora do campo.
    function test_publicar_recusa_raiz_modulo_mais_um_e_o_maximo() public {
        bytes32 logoAcima = bytes32(MODULO + 1);
        bytes32 maximo = bytes32(type(uint256).max);
        vm.startPrank(admin);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.RaizForaDoCampo.selector, logoAcima));
        cadeados.publicarRaiz(1, logoAcima, AGORA - 1, 1);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.RaizForaDoCampo.selector, maximo));
        cadeados.publicarRaiz(1, maximo, AGORA - 1, 1);
        vm.stopPrank();

        assertEq(cadeados.ultimoSnapshot(), 0);
        (bytes32 raiz,,) = cadeados.raizDe(1);
        assertEq(raiz, bytes32(0));
    }

    function test_publicar_aceita_raiz_modulo_menos_um() public {
        bytes32 limite = bytes32(MODULO - 1);
        vm.expectEmit(true, false, false, true, address(cadeados));
        emit Cadeados.RaizPublicada(1, limite, AGORA - 1, 7);
        vm.prank(admin);
        cadeados.publicarRaiz(1, limite, AGORA - 1, 7);

        (bytes32 raiz, uint64 bloco, uint32 nFolhas) = cadeados.raizDe(1);
        assertEq(raiz, limite);
        assertEq(bloco, AGORA - 1);
        assertEq(nFolhas, 7);
        assertEq(cadeados.ultimoSnapshot(), 1);
    }

    // ------------------------------------------------------------------ ordem das fotos e ultimoSnapshot

    function test_ultimoSnapshot_comeca_em_zero() public view {
        assertEq(cadeados.ultimoSnapshot(), 0);
    }

    /// `ultimoSnapshot()` devolve uma palavra só, decodificável como uint64 pelo navegador.
    function test_ultimoSnapshot_devolve_uma_palavra() public {
        vm.prank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 1);
        (bool ok, bytes memory ret) = address(cadeados).staticcall(abi.encodeWithSignature("ultimoSnapshot()"));
        assertTrue(ok);
        assertEq(ret.length, 32);
        assertEq(abi.decode(ret, (uint64)), 1);
    }

    function test_primeira_foto_precisa_ser_a_1() public {
        vm.startPrank(admin);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.SnapshotForaDeOrdem.selector, uint64(0), uint64(1)));
        cadeados.publicarRaiz(0, RAIZ_1, AGORA - 1, 1);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.SnapshotForaDeOrdem.selector, uint64(2), uint64(1)));
        cadeados.publicarRaiz(2, RAIZ_1, AGORA - 1, 1);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.SnapshotForaDeOrdem.selector, type(uint64).max, uint64(1)));
        cadeados.publicarRaiz(type(uint64).max, RAIZ_1, AGORA - 1, 1);
        vm.stopPrank();
        assertEq(cadeados.ultimoSnapshot(), 0);
    }

    function test_ultimoSnapshot_acompanha_as_publicacoes() public {
        vm.startPrank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 3, 1);
        assertEq(cadeados.ultimoSnapshot(), 1);
        cadeados.publicarRaiz(2, RAIZ_2, AGORA - 2, 2);
        assertEq(cadeados.ultimoSnapshot(), 2);
        cadeados.publicarRaiz(3, RAIZ_1, AGORA - 1, 3);
        assertEq(cadeados.ultimoSnapshot(), 3);
        vm.stopPrank();
    }

    function test_publicar_recusa_lacuna() public {
        vm.startPrank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 1);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.SnapshotForaDeOrdem.selector, uint64(3), uint64(2)));
        cadeados.publicarRaiz(3, RAIZ_2, AGORA - 1, 1);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.SnapshotForaDeOrdem.selector, uint64(0), uint64(2)));
        cadeados.publicarRaiz(0, RAIZ_2, AGORA - 1, 1);
        vm.stopPrank();

        assertEq(cadeados.ultimoSnapshot(), 1);
        (bytes32 raiz,,) = cadeados.raizDe(3);
        assertEq(raiz, bytes32(0));
    }

    function test_publicar_recusa_repetir_foto_antiga() public {
        vm.startPrank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 2, 1);
        cadeados.publicarRaiz(2, RAIZ_2, AGORA - 1, 1);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.RaizJaPublicada.selector, uint64(1)));
        cadeados.publicarRaiz(1, RAIZ_2, AGORA - 1, 1);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.RaizJaPublicada.selector, uint64(2)));
        cadeados.publicarRaiz(2, RAIZ_1, AGORA - 1, 1);
        vm.stopPrank();
        assertEq(cadeados.ultimoSnapshot(), 2);
    }

    function test_publicacao_recusada_nao_avanca_ultimoSnapshot() public {
        bytes32 papelAdmin = cadeados.ADMIN();
        vm.startPrank(admin);
        vm.expectRevert(Cadeados.RaizZero.selector);
        cadeados.publicarRaiz(1, bytes32(0), AGORA - 1, 1);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.BlocoNaoPassado.selector, AGORA, uint256(AGORA)));
        cadeados.publicarRaiz(1, RAIZ_1, AGORA, 1);
        vm.stopPrank();
        assertEq(cadeados.ultimoSnapshot(), 0);

        vm.prank(maria);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, maria, papelAdmin)
        );
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 1);
        assertEq(cadeados.ultimoSnapshot(), 0);
    }

    function test_publicar_limites_do_numero_de_folhas() public {
        vm.startPrank(admin);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.NumeroDeFolhasInvalido.selector, uint32(257)));
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 257);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.NumeroDeFolhasInvalido.selector, type(uint32).max));
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, type(uint32).max);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.NumeroDeFolhasInvalido.selector, uint32(0)));
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 0);

        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 256);
        cadeados.publicarRaiz(2, RAIZ_2, AGORA - 1, 1);
        vm.stopPrank();

        (,, uint32 n1) = cadeados.raizDe(1);
        (,, uint32 n2) = cadeados.raizDe(2);
        assertEq(n1, 256);
        assertEq(n2, 1);
    }

    function test_publicar_recusa_bloco_atual_e_futuro() public {
        vm.startPrank(admin);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.BlocoNaoPassado.selector, AGORA, uint256(AGORA)));
        cadeados.publicarRaiz(1, RAIZ_1, AGORA, 1);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.BlocoNaoPassado.selector, AGORA + 1, uint256(AGORA)));
        cadeados.publicarRaiz(1, RAIZ_1, AGORA + 1, 1);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.BlocoNaoPassado.selector, type(uint64).max, uint256(AGORA)));
        cadeados.publicarRaiz(1, RAIZ_1, type(uint64).max, 1);

        // O bloco imediatamente anterior é aceito.
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 1);
        vm.stopPrank();
    }

    function test_publicar_aceita_bloco_zero() public {
        vm.prank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, 0, 1);
        (bytes32 raiz, uint64 bloco, uint32 nFolhas) = cadeados.raizDe(1);
        assertEq(raiz, RAIZ_1);
        assertEq(bloco, 0);
        assertEq(nFolhas, 1);
    }

    /// O bloco é guardado e devolvido inteiro, em 64 bits: nada é cortado acima de 2^32.
    function test_bloco_acima_de_2_elevado_a_32_e_guardado_inteiro() public {
        uint64 grande = (uint64(1) << 32) + 12345;
        uint64 maior = (uint64(1) << 40) + 7;
        vm.roll(uint256(maior) + 100);

        vm.startPrank(admin);
        vm.expectEmit(true, false, false, true, address(cadeados));
        emit Cadeados.RaizPublicada(1, RAIZ_1, grande, 1);
        cadeados.publicarRaiz(1, RAIZ_1, grande, 1);
        vm.expectEmit(true, false, false, true, address(cadeados));
        emit Cadeados.RaizPublicada(2, RAIZ_2, maior, 2);
        cadeados.publicarRaiz(2, RAIZ_2, maior, 2);
        vm.stopPrank();

        (bytes32 r1, uint64 b1, uint32 n1) = cadeados.raizDe(1);
        (bytes32 r2, uint64 b2, uint32 n2) = cadeados.raizDe(2);
        assertEq(r1, RAIZ_1);
        assertEq(b1, grande);
        assertEq(b1, 4294979641);
        assertEq(n1, 1);
        assertEq(r2, RAIZ_2);
        assertEq(b2, maior);
        assertEq(b2, 1099511627783);
        assertEq(n2, 2);

        // A ordem dos blocos também é comparada com o número inteiro.
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.BlocoAnteriorAoDaUltimaFoto.selector, grande, maior));
        cadeados.publicarRaiz(3, RAIZ_1, grande, 1);
    }

    /// Limitação declarada, não defeito: se o único ADMIN renuncia ao papel, ninguém mais publica raízes e não
    /// há como nomear outro. As fotos já publicadas continuam legíveis e os cadeados continuam funcionando.
    function test_limitacao_se_o_unico_admin_renuncia_ninguem_mais_publica() public {
        bytes32 papelAdmin = cadeados.ADMIN();
        vm.startPrank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 3);
        cadeados.renounceRole(papelAdmin, admin);
        vm.stopPrank();
        assertFalse(cadeados.hasRole(papelAdmin, admin));

        address[4] memory todos = [admin, maria, joao, address(this)];
        for (uint256 i = 0; i < todos.length; i++) {
            bytes memory semPapel =
                abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, todos[i], papelAdmin);
            vm.startPrank(todos[i]);
            vm.expectRevert(semPapel);
            cadeados.publicarRaiz(2, RAIZ_2, AGORA - 1, 3);
            // Nem dá para devolver o papel a alguém.
            vm.expectRevert(semPapel);
            cadeados.grantRole(papelAdmin, todos[i]);
            vm.stopPrank();
        }

        assertEq(cadeados.ultimoSnapshot(), 1);
        (bytes32 raiz, uint64 bloco, uint32 nFolhas) = cadeados.raizDe(1);
        assertEq(raiz, RAIZ_1);
        assertEq(bloco, AGORA - 1);
        assertEq(nFolhas, 3);

        vm.prank(maria);
        cadeados.registrar(IMP_A);
        vm.prank(maria);
        cadeados.trocarCadeado(IMP_B);
        assertEq(cadeados.impressaoDe(maria), IMP_B);
    }

    function test_raizDe_sem_publicacao_devolve_zeros() public view {
        uint64[3] memory ids = [uint64(0), uint64(1), type(uint64).max];
        for (uint256 i = 0; i < ids.length; i++) {
            (bytes32 raiz, uint64 bloco, uint32 nFolhas) = cadeados.raizDe(ids[i]);
            assertEq(raiz, bytes32(0));
            assertEq(bloco, 0);
            assertEq(nFolhas, 0);
        }
    }

    function test_publicacao_recusada_nao_deixa_rastro() public {
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.NumeroDeFolhasInvalido.selector, uint32(300)));
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 300);
        (bytes32 raiz,,) = cadeados.raizDe(1);
        assertEq(raiz, bytes32(0));

        // E a foto 1 continua livre para a publicação correta.
        vm.prank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 30);
        (raiz,,) = cadeados.raizDe(1);
        assertEq(raiz, RAIZ_1);
    }

    function test_cadeados_e_raizes_nao_se_misturam() public {
        // Registrar e trocar não mexem nas raízes; publicar não mexe nos cadeados.
        vm.prank(maria);
        cadeados.registrar(IMP_A);
        vm.prank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 1);
        vm.prank(maria);
        cadeados.trocarCadeado(IMP_B);

        (bytes32 raiz,,) = cadeados.raizDe(1);
        assertEq(raiz, RAIZ_1);
        assertEq(cadeados.impressaoDe(maria), IMP_B);
        assertFalse(cadeados.impressaoUsada(RAIZ_1));
    }

    // ------------------------------------------------------------------ o bloco das fotos não volta atrás

    /// O script do snapshot reconhece a recusa pelo seletor: nome e tipos ficam fixos.
    function test_assinatura_do_erro_de_bloco_anterior() public pure {
        assertEq(
            Cadeados.BlocoAnteriorAoDaUltimaFoto.selector,
            bytes4(keccak256("BlocoAnteriorAoDaUltimaFoto(uint64,uint64)"))
        );
    }

    function test_publicar_recusa_bloco_anterior_ao_da_ultima_foto() public {
        vm.startPrank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 5, 3);

        // Um bloco antes da foto 1, e bem antes: recusados, com os dois valores no erro.
        vm.expectRevert(abi.encodeWithSelector(Cadeados.BlocoAnteriorAoDaUltimaFoto.selector, AGORA - 6, AGORA - 5));
        cadeados.publicarRaiz(2, RAIZ_2, AGORA - 6, 4);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.BlocoAnteriorAoDaUltimaFoto.selector, uint64(0), AGORA - 5));
        cadeados.publicarRaiz(2, RAIZ_2, 0, 4);
        vm.stopPrank();

        // A recusa não deixa rastro: a foto 2 continua livre.
        assertEq(cadeados.ultimoSnapshot(), 1);
        (bytes32 raiz, uint64 bloco, uint32 nFolhas) = cadeados.raizDe(2);
        assertEq(raiz, bytes32(0));
        assertEq(bloco, 0);
        assertEq(nFolhas, 0);

        // E a publicação correta, num bloco depois do da foto 1, é aceita.
        vm.prank(admin);
        cadeados.publicarRaiz(2, RAIZ_2, AGORA - 4, 4);
        assertEq(cadeados.ultimoSnapshot(), 2);
        (raiz, bloco, nFolhas) = cadeados.raizDe(2);
        assertEq(raiz, RAIZ_2);
        assertEq(bloco, AGORA - 4);
        assertEq(nFolhas, 4);
    }

    function test_duas_fotos_no_mesmo_bloco_sao_aceitas() public {
        vm.startPrank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 5, 3);
        vm.expectEmit(true, false, false, true, address(cadeados));
        emit Cadeados.RaizPublicada(2, RAIZ_2, AGORA - 5, 4);
        cadeados.publicarRaiz(2, RAIZ_2, AGORA - 5, 4);
        vm.stopPrank();

        (, uint64 b1,) = cadeados.raizDe(1);
        (, uint64 b2,) = cadeados.raizDe(2);
        assertEq(b1, AGORA - 5);
        assertEq(b2, AGORA - 5);
        assertEq(cadeados.ultimoSnapshot(), 2);
    }

    /// A foto 1 não tem anterior: vale só a regra do bloco já passado, do bloco zero ao imediatamente anterior.
    function test_primeira_foto_nao_tem_anterior_para_comparar() public {
        Cadeados outro = new Cadeados(admin);
        vm.startPrank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, 0, 1);
        outro.publicarRaiz(1, RAIZ_1, AGORA - 1, 1);
        vm.stopPrank();

        (, uint64 b1,) = cadeados.raizDe(1);
        (, uint64 b2,) = outro.raizDe(1);
        assertEq(b1, 0);
        assertEq(b2, AGORA - 1);
    }

    /// A comparação é sempre com a foto imediatamente anterior, e o tempo passar não muda nada.
    function test_bloco_e_comparado_com_o_da_ultima_foto_publicada() public {
        vm.startPrank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, 10, 1);
        cadeados.publicarRaiz(2, RAIZ_2, 20, 1);

        vm.roll(AGORA + 5000);
        // 15 é depois da foto 1, mas antes da foto 2.
        vm.expectRevert(abi.encodeWithSelector(Cadeados.BlocoAnteriorAoDaUltimaFoto.selector, uint64(15), uint64(20)));
        cadeados.publicarRaiz(3, RAIZ_1, 15, 1);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.BlocoAnteriorAoDaUltimaFoto.selector, uint64(19), uint64(20)));
        cadeados.publicarRaiz(3, RAIZ_1, 19, 1);

        cadeados.publicarRaiz(3, RAIZ_1, 20, 1);
        cadeados.publicarRaiz(4, RAIZ_2, AGORA + 4999, 1);
        vm.stopPrank();
        assertEq(cadeados.ultimoSnapshot(), 4);
    }

    /// A regra nova é a última conferência: quando a chamada tem outro problema, o erro continua sendo o antigo.
    function test_bloco_anterior_e_a_ultima_conferencia() public {
        bytes32 papelAdmin = cadeados.ADMIN();
        uint64 antes = AGORA - 6;
        vm.startPrank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 5, 1);

        vm.expectRevert(abi.encodeWithSelector(Cadeados.RaizJaPublicada.selector, uint64(1)));
        cadeados.publicarRaiz(1, RAIZ_2, antes, 1);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.SnapshotForaDeOrdem.selector, uint64(3), uint64(2)));
        cadeados.publicarRaiz(3, RAIZ_2, antes, 1);
        vm.expectRevert(Cadeados.RaizZero.selector);
        cadeados.publicarRaiz(2, bytes32(0), antes, 1);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.RaizForaDoCampo.selector, bytes32(MODULO)));
        cadeados.publicarRaiz(2, bytes32(MODULO), antes, 1);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.NumeroDeFolhasInvalido.selector, uint32(0)));
        cadeados.publicarRaiz(2, RAIZ_2, antes, 0);
        vm.stopPrank();

        vm.prank(maria);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, maria, papelAdmin)
        );
        cadeados.publicarRaiz(2, RAIZ_2, antes, 1);

        // Sem nenhum outro problema, aí sim aparece o erro novo.
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.BlocoAnteriorAoDaUltimaFoto.selector, antes, AGORA - 5));
        cadeados.publicarRaiz(2, RAIZ_2, antes, 1);
        assertEq(cadeados.ultimoSnapshot(), 1);
    }

    // ------------------------------------------------------------------ fuzz

    /// A foto 2 é aceita se, e só se, o seu bloco não for anterior ao da foto 1.
    function testFuzz_segunda_foto_so_e_aceita_se_o_bloco_nao_volta(uint64 b1, uint64 b2) public {
        b1 = uint64(bound(b1, 0, AGORA - 1));
        b2 = uint64(bound(b2, 0, AGORA - 1));

        vm.startPrank(admin);
        cadeados.publicarRaiz(1, RAIZ_1, b1, 1);
        if (b2 >= b1) {
            cadeados.publicarRaiz(2, RAIZ_2, b2, 1);
            assertEq(cadeados.ultimoSnapshot(), 2);
            (, uint64 bloco,) = cadeados.raizDe(2);
            assertEq(bloco, b2);
        } else {
            vm.expectRevert(abi.encodeWithSelector(Cadeados.BlocoAnteriorAoDaUltimaFoto.selector, b2, b1));
            cadeados.publicarRaiz(2, RAIZ_2, b2, 1);
            assertEq(cadeados.ultimoSnapshot(), 1);
        }
        vm.stopPrank();
    }

    function testFuzz_registrar_aceita_todo_elemento_do_campo(uint256 x, address quem) public {
        vm.assume(quem != address(0));
        x = bound(x, 1, MODULO - 1);
        vm.expectEmit(true, false, false, true, address(cadeados));
        emit Cadeados.CadeadoRegistrado(quem, bytes32(x));
        vm.prank(quem);
        cadeados.registrar(bytes32(x));
        assertEq(cadeados.impressaoDe(quem), bytes32(x));
        assertTrue(cadeados.impressaoUsada(bytes32(x)));
    }

    function testFuzz_registrar_recusa_fora_do_campo(uint256 x) public {
        x = bound(x, MODULO, type(uint256).max);
        vm.prank(maria);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoForaDoCampo.selector, bytes32(x)));
        cadeados.registrar(bytes32(x));
        assertEq(cadeados.impressaoDe(maria), bytes32(0));
    }

    function testFuzz_trocar_recusa_fora_do_campo(uint256 x) public {
        x = bound(x, MODULO, type(uint256).max);
        vm.prank(maria);
        cadeados.registrar(IMP_A);
        vm.prank(maria);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoForaDoCampo.selector, bytes32(x)));
        cadeados.trocarCadeado(bytes32(x));
        assertEq(cadeados.impressaoDe(maria), IMP_A);
    }

    /// Qualquer impressão que já foi usada, por qualquer carteira, atual ou trocada, nunca é aceita de novo.
    function testFuzz_impressao_usada_nunca_volta(uint256 a, uint256 b, uint256 c) public {
        a = bound(a, 1, MODULO - 1);
        b = bound(b, 1, MODULO - 1);
        c = bound(c, 1, MODULO - 1);
        vm.assume(a != b && b != c && a != c);

        vm.prank(maria);
        cadeados.registrar(bytes32(a));
        vm.prank(maria);
        cadeados.trocarCadeado(bytes32(b));

        // Antiga (a) e atual (b) de Maria: recusadas para João, no registro e na troca.
        vm.prank(joao);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoJaUsada.selector, bytes32(a)));
        cadeados.registrar(bytes32(a));
        vm.prank(joao);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoJaUsada.selector, bytes32(b)));
        cadeados.registrar(bytes32(b));

        vm.prank(joao);
        cadeados.registrar(bytes32(c));
        vm.prank(joao);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoJaUsada.selector, bytes32(a)));
        cadeados.trocarCadeado(bytes32(a));

        // Maria também não volta para a antiga nem pega a de João.
        vm.prank(maria);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoJaUsada.selector, bytes32(a)));
        cadeados.trocarCadeado(bytes32(a));
        vm.prank(maria);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.ImpressaoJaUsada.selector, bytes32(c)));
        cadeados.trocarCadeado(bytes32(c));
    }

    function testFuzz_publicar_recusa_raiz_fora_do_campo(uint256 x) public {
        x = bound(x, MODULO, type(uint256).max);
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.RaizForaDoCampo.selector, bytes32(x)));
        cadeados.publicarRaiz(1, bytes32(x), AGORA - 1, 1);
        assertEq(cadeados.ultimoSnapshot(), 0);
    }

    function testFuzz_quem_nao_e_admin_nao_publica(address quem) public {
        vm.assume(quem != admin);
        bytes32 papelAdmin = cadeados.ADMIN();
        vm.prank(quem);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, quem, papelAdmin)
        );
        cadeados.publicarRaiz(1, RAIZ_1, AGORA - 1, 1);
    }

    function testFuzz_publicar_e_ler_de_volta_sem_sobrescrever(
        uint256 raiz,
        uint64 bloco,
        uint32 nFolhas,
        uint256 outraRaiz
    ) public {
        uint64 id = 1;
        raiz = bound(raiz, 1, MODULO - 1);
        outraRaiz = bound(outraRaiz, 1, MODULO - 1);
        bloco = uint64(bound(bloco, 0, AGORA - 1));
        nFolhas = uint32(bound(nFolhas, 1, 256));

        vm.expectEmit(true, false, false, true, address(cadeados));
        emit Cadeados.RaizPublicada(id, bytes32(raiz), bloco, nFolhas);
        vm.prank(admin);
        cadeados.publicarRaiz(id, bytes32(raiz), bloco, nFolhas);

        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(Cadeados.RaizJaPublicada.selector, id));
        cadeados.publicarRaiz(id, bytes32(outraRaiz), bloco, nFolhas);

        (bytes32 r, uint64 b, uint32 n) = cadeados.raizDe(id);
        assertEq(r, bytes32(raiz));
        assertEq(b, bloco);
        assertEq(n, nFolhas);
    }

    /// Depois de `n` fotos, só a `n + 1` é aceita: as antigas são "já publicada"; o resto, "fora de ordem".
    function testFuzz_so_aceita_a_proxima_foto(uint8 n, uint64 id) public {
        n = uint8(bound(n, 0, 20));
        vm.startPrank(admin);
        for (uint64 i = 1; i <= n; i++) {
            cadeados.publicarRaiz(i, bytes32(uint256(i)), AGORA - 1, 1);
        }
        assertEq(cadeados.ultimoSnapshot(), n);

        uint64 esperado = uint64(n) + 1;
        if (id == esperado) {
            cadeados.publicarRaiz(id, RAIZ_1, AGORA - 1, 1);
            assertEq(cadeados.ultimoSnapshot(), esperado);
        } else {
            if (id >= 1 && id <= n) {
                vm.expectRevert(abi.encodeWithSelector(Cadeados.RaizJaPublicada.selector, id));
            } else {
                vm.expectRevert(abi.encodeWithSelector(Cadeados.SnapshotForaDeOrdem.selector, id, esperado));
            }
            cadeados.publicarRaiz(id, RAIZ_1, AGORA - 1, 1);
            assertEq(cadeados.ultimoSnapshot(), n);
        }
        vm.stopPrank();
    }

    function testFuzz_raizDe_nunca_reverte_e_devolve_zeros(uint64 id) public view {
        (bytes32 raiz, uint64 bloco, uint32 nFolhas) = cadeados.raizDe(id);
        assertEq(raiz, bytes32(0));
        assertEq(bloco, 0);
        assertEq(nFolhas, 0);
    }
}
