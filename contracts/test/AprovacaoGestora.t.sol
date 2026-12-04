// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {Cadeados} from "../src/Cadeados.sol";
import {AprovacaoGestora} from "../src/AprovacaoGestora.sol";

/// Testes da AprovacaoGestora (ADR 0028). Escritos antes do contrato.
///
/// O que se quer garantir:
/// - só a gestora (papel EMISSOR) aprova e revoga;
/// - só se aprova impressão já registrada no Cadeados;
/// - cadeado revogado nunca volta a valer (o segredo antigo fica inútil para sempre);
/// - uma aprovação não se repete e uma revogação exige motivo.
contract AprovacaoGestoraTest is Test {
    Cadeados internal cadeados;
    AprovacaoGestora internal aprovacao;

    address internal gestora = makeAddr("gestora");
    address internal maria = makeAddr("maria");
    address internal joao = makeAddr("joao");
    address internal estranho = makeAddr("estranho");

    bytes32 internal constant IMP_MARIA = bytes32(uint256(0xA11CE));
    bytes32 internal constant IMP_JOAO = bytes32(uint256(0xB0B));
    bytes32 internal constant IMP_NOVA_MARIA = bytes32(uint256(0xC0FFEE));
    bytes32 internal constant IMP_NAO_REGISTRADA = bytes32(uint256(0xDEAD));

    function setUp() public {
        cadeados = new Cadeados(gestora);
        aprovacao = new AprovacaoGestora(gestora, address(cadeados));
        vm.prank(maria);
        cadeados.registrar(IMP_MARIA);
        vm.prank(joao);
        cadeados.registrar(IMP_JOAO);
    }

    function _lista(bytes32 a) internal pure returns (bytes32[] memory l) {
        l = new bytes32[](1);
        l[0] = a;
    }

    function _lista(bytes32 a, bytes32 b) internal pure returns (bytes32[] memory l) {
        l = new bytes32[](2);
        l[0] = a;
        l[1] = b;
    }

    // ------------------------------------------------------------------ construtor e papéis

    function test_gestora_recebe_admin_e_emissor() public view {
        assertTrue(aprovacao.hasRole(aprovacao.ADMIN(), gestora));
        assertTrue(aprovacao.hasRole(aprovacao.EMISSOR(), gestora));
        assertEq(aprovacao.EMISSOR(), keccak256("EMISSOR"));
        assertEq(aprovacao.ADMIN(), aprovacao.DEFAULT_ADMIN_ROLE());
        assertEq(address(aprovacao.cadeados()), address(cadeados));
    }

    function test_construtor_recusa_endereco_zero() public {
        vm.expectRevert(AprovacaoGestora.EnderecoInvalido.selector);
        new AprovacaoGestora(address(0), address(cadeados));
        vm.expectRevert(AprovacaoGestora.EnderecoInvalido.selector);
        new AprovacaoGestora(gestora, address(0));
    }

    function test_assinaturas_dos_eventos() public pure {
        assertEq(AprovacaoGestora.CadeadoAprovado.selector, keccak256("CadeadoAprovado(bytes32)"));
        assertEq(AprovacaoGestora.CadeadoRevogado.selector, keccak256("CadeadoRevogado(bytes32,string)"));
    }

    // ------------------------------------------------------------------ aprovar

    function test_gestora_aprova_varios_de_uma_vez() public {
        vm.expectEmit(true, false, false, true, address(aprovacao));
        emit AprovacaoGestora.CadeadoAprovado(IMP_MARIA);
        vm.expectEmit(true, false, false, true, address(aprovacao));
        emit AprovacaoGestora.CadeadoAprovado(IMP_JOAO);
        vm.prank(gestora);
        aprovacao.aprovar(_lista(IMP_MARIA, IMP_JOAO));
        assertTrue(aprovacao.aprovada(IMP_MARIA));
        assertTrue(aprovacao.aprovada(IMP_JOAO));
        assertEq(uint8(aprovacao.situacaoDe(IMP_MARIA)), uint8(AprovacaoGestora.Situacao.APROVADA));
    }

    function test_sem_aprovacao_nao_vale() public view {
        assertFalse(aprovacao.aprovada(IMP_MARIA));
        assertEq(uint8(aprovacao.situacaoDe(IMP_MARIA)), uint8(AprovacaoGestora.Situacao.NUNCA));
    }

    function test_so_a_gestora_aprova() public {
        bytes32 emissor = aprovacao.EMISSOR();
        vm.expectRevert(abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, maria, emissor));
        vm.prank(maria);
        aprovacao.aprovar(_lista(IMP_MARIA));
    }

    function test_recusa_impressao_que_nao_esta_no_cadeados() public {
        vm.expectRevert(abi.encodeWithSelector(AprovacaoGestora.ImpressaoNaoRegistrada.selector, IMP_NAO_REGISTRADA));
        vm.prank(gestora);
        aprovacao.aprovar(_lista(IMP_NAO_REGISTRADA));
    }

    function test_recusa_lista_vazia() public {
        vm.expectRevert(AprovacaoGestora.ListaVazia.selector);
        vm.prank(gestora);
        aprovacao.aprovar(new bytes32[](0));
    }

    function test_recusa_aprovar_duas_vezes() public {
        vm.startPrank(gestora);
        aprovacao.aprovar(_lista(IMP_MARIA));
        vm.expectRevert(abi.encodeWithSelector(AprovacaoGestora.JaAprovada.selector, IMP_MARIA));
        aprovacao.aprovar(_lista(IMP_MARIA));
        vm.stopPrank();
    }

    function test_lista_com_um_problema_nao_aprova_nenhum() public {
        vm.expectRevert(abi.encodeWithSelector(AprovacaoGestora.ImpressaoNaoRegistrada.selector, IMP_NAO_REGISTRADA));
        vm.prank(gestora);
        aprovacao.aprovar(_lista(IMP_MARIA, IMP_NAO_REGISTRADA));
        assertFalse(aprovacao.aprovada(IMP_MARIA));
    }

    // ------------------------------------------------------------------ revogar e trocar o cadeado

    function test_gestora_revoga_com_motivo() public {
        vm.startPrank(gestora);
        aprovacao.aprovar(_lista(IMP_MARIA));
        vm.expectEmit(true, false, false, true, address(aprovacao));
        emit AprovacaoGestora.CadeadoRevogado(IMP_MARIA, "CELULAR_PERDIDO");
        aprovacao.revogar(IMP_MARIA, "CELULAR_PERDIDO");
        vm.stopPrank();
        assertFalse(aprovacao.aprovada(IMP_MARIA));
        assertEq(uint8(aprovacao.situacaoDe(IMP_MARIA)), uint8(AprovacaoGestora.Situacao.REVOGADA));
    }

    function test_revogado_nunca_volta() public {
        vm.startPrank(gestora);
        aprovacao.aprovar(_lista(IMP_MARIA));
        aprovacao.revogar(IMP_MARIA, "SEGREDO_VAZADO");
        vm.expectRevert(abi.encodeWithSelector(AprovacaoGestora.JaRevogada.selector, IMP_MARIA));
        aprovacao.aprovar(_lista(IMP_MARIA));
        vm.stopPrank();
    }

    function test_so_revoga_o_que_esta_aprovado() public {
        vm.startPrank(gestora);
        vm.expectRevert(abi.encodeWithSelector(AprovacaoGestora.NaoAprovada.selector, IMP_MARIA));
        aprovacao.revogar(IMP_MARIA, "SEGREDO_VAZADO");
        aprovacao.aprovar(_lista(IMP_MARIA));
        aprovacao.revogar(IMP_MARIA, "SEGREDO_VAZADO");
        vm.expectRevert(abi.encodeWithSelector(AprovacaoGestora.NaoAprovada.selector, IMP_MARIA));
        aprovacao.revogar(IMP_MARIA, "SEGREDO_VAZADO");
        vm.stopPrank();
    }

    function test_revogar_exige_motivo() public {
        vm.startPrank(gestora);
        aprovacao.aprovar(_lista(IMP_MARIA));
        vm.expectRevert(AprovacaoGestora.MotivoVazio.selector);
        aprovacao.revogar(IMP_MARIA, "");
        vm.stopPrank();
    }

    function test_so_a_gestora_revoga() public {
        vm.prank(gestora);
        aprovacao.aprovar(_lista(IMP_MARIA));
        bytes32 emissor = aprovacao.EMISSOR();
        vm.expectRevert(abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, estranho, emissor));
        vm.prank(estranho);
        aprovacao.revogar(IMP_MARIA, "SEGREDO_VAZADO");
    }

    /// Celular perdido: a gestora revoga o cadeado antigo, a Maria troca o cadeado no Cadeados e a gestora
    /// aprova o novo. O antigo fica revogado para sempre; o novo vale.
    function test_rotacao_completa() public {
        vm.prank(gestora);
        aprovacao.aprovar(_lista(IMP_MARIA));

        vm.prank(gestora);
        aprovacao.revogar(IMP_MARIA, "CELULAR_PERDIDO");
        vm.prank(maria);
        cadeados.trocarCadeado(IMP_NOVA_MARIA);
        vm.prank(gestora);
        aprovacao.aprovar(_lista(IMP_NOVA_MARIA));

        assertFalse(aprovacao.aprovada(IMP_MARIA));
        assertTrue(aprovacao.aprovada(IMP_NOVA_MARIA));
        assertEq(cadeados.impressaoDe(maria), IMP_NOVA_MARIA);
    }

    /// Fuzz: qualquer impressão que não foi registrada no Cadeados é recusada.
    function testFuzz_so_aprova_registrada(bytes32 impressao) public {
        vm.assume(impressao != IMP_MARIA && impressao != IMP_JOAO);
        vm.expectRevert(abi.encodeWithSelector(AprovacaoGestora.ImpressaoNaoRegistrada.selector, impressao));
        vm.prank(gestora);
        aprovacao.aprovar(_lista(impressao));
    }
}
