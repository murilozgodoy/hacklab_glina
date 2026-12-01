// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, Vm} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {CotaToken} from "../src/CotaToken.sol";

/// Testes do CotaToken (seções 5.2 e 6.1 do CLAUDE.md). Escritos antes do contrato.
/// Unidades: decimals = 6, então 1 cota = 1_000_000 unidades mínimas.
contract CotaTokenTest is Test {
    CotaToken internal cota;

    address internal admin = makeAddr("admin");
    address internal emissor = makeAddr("emissor");
    address internal compliance = makeAddr("compliance");
    address internal maria = makeAddr("maria");
    address internal joao = makeAddr("joao");
    address internal pedro = makeAddr("pedro");
    /// Alguém de fora: sem papel, sem cotas e sem permissão de ninguém.
    address internal estranho = makeAddr("estranho");

    uint256 internal constant UMA_COTA = 1_000_000;
    bytes32 internal constant REF = keccak256("pagamento FICTICIO 001");

    function setUp() public {
        cota = new CotaToken(admin, emissor, compliance);
    }

    // ------------------------------------------------------------------ básico

    function test_decimals_e_seis() public view {
        assertEq(cota.decimals(), 6);
    }

    function test_nome_e_simbolo_marcados_como_ficticios() public view {
        assertEq(cota.name(), "Cota FICTICIA D-5");
        assertEq(cota.symbol(), "COTAFIC");
    }

    function test_papeis_iniciais() public view {
        assertTrue(cota.hasRole(cota.ADMIN(), admin));
        assertTrue(cota.hasRole(cota.EMISSOR(), emissor));
        assertTrue(cota.hasRole(cota.COMPLIANCE(), compliance));
        // ADMIN é o papel administrador padrão do OpenZeppelin e administra os outros dois.
        assertEq(cota.ADMIN(), cota.DEFAULT_ADMIN_ROLE());
        assertEq(cota.getRoleAdmin(cota.EMISSOR()), cota.ADMIN());
        assertEq(cota.getRoleAdmin(cota.COMPLIANCE()), cota.ADMIN());
        // Ninguém acumula papel por acidente.
        assertFalse(cota.hasRole(cota.EMISSOR(), admin));
        assertFalse(cota.hasRole(cota.COMPLIANCE(), emissor));
    }

    function test_construtor_recusa_endereco_zero() public {
        vm.expectRevert(CotaToken.CarteiraInvalida.selector);
        new CotaToken(address(0), emissor, compliance);
        vm.expectRevert(CotaToken.CarteiraInvalida.selector);
        new CotaToken(admin, address(0), compliance);
        vm.expectRevert(CotaToken.CarteiraInvalida.selector);
        new CotaToken(admin, emissor, address(0));
    }

    function test_admin_concede_e_revoga_papel() public {
        bytes32 papelEmissor = cota.EMISSOR();
        vm.prank(admin);
        cota.grantRole(papelEmissor, pedro);
        assertTrue(cota.hasRole(papelEmissor, pedro));

        vm.prank(pedro);
        cota.emitir(maria, UMA_COTA, REF);
        assertEq(cota.balanceOf(maria), UMA_COTA);

        vm.prank(admin);
        cota.revokeRole(papelEmissor, pedro);
        vm.prank(pedro);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, pedro, papelEmissor)
        );
        cota.emitir(maria, UMA_COTA, REF);
    }

    function test_quem_nao_e_admin_nao_concede_papel() public {
        bytes32 papelEmissor = cota.EMISSOR();
        bytes32 papelAdmin = cota.ADMIN();
        vm.prank(emissor);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, emissor, papelAdmin)
        );
        cota.grantRole(papelEmissor, maria);
    }

    // ------------------------------------------------------------------ papéis

    function test_hashes_dos_papeis() public view {
        // O site e o indexador filtram RoleGranted por estes valores (seção 6.1 do CLAUDE.md).
        assertEq(cota.ADMIN(), bytes32(0));
        assertEq(cota.EMISSOR(), keccak256("EMISSOR"));
        assertEq(cota.COMPLIANCE(), keccak256("COMPLIANCE"));
    }

    function test_construtor_emite_RoleGranted_dos_tres_papeis() public {
        vm.recordLogs();
        CotaToken nova = new CotaToken(admin, emissor, compliance);
        Vm.Log[] memory logs = vm.getRecordedLogs();

        // Quem concede (sender) é quem publica o contrato: aqui, este teste.
        assertEq(logs.length, 3);
        _conferirRoleGranted(logs[0], address(nova), bytes32(0), admin, address(this));
        _conferirRoleGranted(logs[1], address(nova), keccak256("EMISSOR"), emissor, address(this));
        _conferirRoleGranted(logs[2], address(nova), keccak256("COMPLIANCE"), compliance, address(this));
    }

    function test_so_admin_concede_e_revoga_papeis() public {
        bytes32 papelAdmin = cota.ADMIN();
        bytes32[3] memory papeis = [cota.ADMIN(), cota.EMISSOR(), cota.COMPLIANCE()];
        address[3] memory donos = [admin, emissor, compliance];
        address[4] memory outros = [emissor, compliance, maria, estranho];

        for (uint256 i = 0; i < outros.length; i++) {
            bytes memory erro =
                abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, outros[i], papelAdmin);
            for (uint256 j = 0; j < papeis.length; j++) {
                vm.prank(outros[i]);
                vm.expectRevert(erro);
                cota.grantRole(papeis[j], pedro);
                // Nem dar o papel a si mesmo, nem tirar o de quem tem.
                vm.prank(outros[i]);
                vm.expectRevert(erro);
                cota.grantRole(papeis[j], outros[i]);
                vm.prank(outros[i]);
                vm.expectRevert(erro);
                cota.revokeRole(papeis[j], donos[j]);
            }
        }

        // Nada mudou.
        for (uint256 j = 0; j < papeis.length; j++) {
            assertTrue(cota.hasRole(papeis[j], donos[j]));
            assertFalse(cota.hasRole(papeis[j], pedro));
            assertFalse(cota.hasRole(papeis[j], estranho));
        }
    }

    function test_admin_concede_papel_e_emite_RoleGranted() public {
        bytes32 papelCompliance = cota.COMPLIANCE();
        vm.expectEmit(true, true, true, true, address(cota));
        emit IAccessControl.RoleGranted(papelCompliance, pedro, admin);
        vm.prank(admin);
        cota.grantRole(papelCompliance, pedro);

        vm.prank(pedro);
        cota.bloquear(maria, "x");
        assertTrue(cota.bloqueada(maria));
    }

    function test_emissor_revogado_nao_emite_mais() public {
        bytes32 papelEmissor = cota.EMISSOR();
        _emitir(maria, UMA_COTA);

        vm.expectEmit(true, true, true, true, address(cota));
        emit IAccessControl.RoleRevoked(papelEmissor, emissor, admin);
        vm.prank(admin);
        cota.revokeRole(papelEmissor, emissor);
        assertFalse(cota.hasRole(papelEmissor, emissor));

        vm.prank(emissor);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, emissor, papelEmissor)
        );
        cota.emitir(maria, UMA_COTA, REF);
        // O que já foi emitido continua valendo.
        assertEq(cota.balanceOf(maria), UMA_COTA);
        assertEq(cota.totalSupply(), UMA_COTA);
    }

    // Os três testes abaixo documentam o comportamento atual. São limitações declaradas no README, não regras
    // desejadas: o bloqueio trava as cotas da carteira, não os papéis dela.

    function test_emissor_bloqueado_ainda_emite_para_outros() public {
        vm.prank(compliance);
        cota.bloquear(emissor, "x");

        vm.prank(emissor);
        cota.emitir(joao, UMA_COTA, REF);
        assertEq(cota.balanceOf(joao), UMA_COTA);

        // Só não recebe as próprias emissões, como qualquer carteira bloqueada.
        vm.prank(emissor);
        vm.expectRevert(abi.encodeWithSelector(CotaToken.CarteiraBloqueada.selector, emissor));
        cota.emitir(emissor, UMA_COTA, REF);
    }

    function test_compliance_bloqueado_desbloqueia_a_si_mesmo() public {
        vm.startPrank(compliance);
        cota.bloquear(compliance, "x");
        assertTrue(cota.bloqueada(compliance));
        cota.bloquear(maria, "y"); // e continua bloqueando os outros
        cota.desbloquear(compliance);
        vm.stopPrank();
        assertFalse(cota.bloqueada(compliance));
        assertTrue(cota.bloqueada(maria));
    }

    function test_admin_que_renuncia_deixa_o_contrato_sem_administrador() public {
        bytes32 papelAdmin = cota.ADMIN();
        bytes32 papelCompliance = cota.COMPLIANCE();

        vm.expectEmit(true, true, true, true, address(cota));
        emit IAccessControl.RoleRevoked(papelAdmin, admin, admin);
        vm.prank(admin);
        cota.renounceRole(papelAdmin, admin);

        // Ninguém mais concede nem revoga. Quem já tinha papel continua com ele.
        vm.prank(admin);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, admin, papelAdmin)
        );
        cota.grantRole(papelCompliance, joao);
        vm.prank(admin);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, admin, papelAdmin)
        );
        cota.revokeRole(papelCompliance, compliance);
        assertTrue(cota.hasRole(papelCompliance, compliance));
    }

    // ------------------------------------------------------------------ emissão

    function test_emitir_com_referencia_gera_transfer_e_emissao() public {
        vm.expectEmit(true, true, false, true, address(cota));
        emit IERC20.Transfer(address(0), maria, 100 * UMA_COTA);
        vm.expectEmit(true, false, false, true, address(cota));
        emit CotaToken.Emissao(maria, 100 * UMA_COTA, REF);

        vm.prank(emissor);
        cota.emitir(maria, 100 * UMA_COTA, REF);

        assertEq(cota.balanceOf(maria), 100 * UMA_COTA);
        assertEq(cota.totalSupply(), 100 * UMA_COTA);
    }

    function test_emitir_sem_referencia_e_permitido() public {
        // "Emissão sem referência de pagamento" é uma anomalia que o site precisa conseguir mostrar.
        vm.expectEmit(true, false, false, true, address(cota));
        emit CotaToken.Emissao(maria, 5 * UMA_COTA, bytes32(0));

        vm.prank(emissor);
        cota.emitir(maria, 5 * UMA_COTA, bytes32(0));
        assertEq(cota.balanceOf(maria), 5 * UMA_COTA);
    }

    function test_emissao_tem_dois_logs_na_mesma_transacao_na_ordem_transfer_emissao() public {
        vm.recordLogs();
        vm.prank(emissor);
        cota.emitir(maria, 7 * UMA_COTA, REF);
        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 2);
        assertEq(logs[0].emitter, address(cota));
        assertEq(logs[0].topics[0], IERC20.Transfer.selector);
        assertEq(logs[0].topics[1], bytes32(0)); // de: endereço zero
        assertEq(logs[0].topics[2], bytes32(uint256(uint160(maria))));
        assertEq(logs[1].emitter, address(cota));
        assertEq(logs[1].topics[0], CotaToken.Emissao.selector);
        assertEq(logs[1].topics[1], bytes32(uint256(uint160(maria))));
        (uint256 qtd, bytes32 ref) = abi.decode(logs[1].data, (uint256, bytes32));
        assertEq(qtd, 7 * UMA_COTA);
        assertEq(ref, REF);
    }

    function test_so_emissor_emite() public {
        bytes32 papelEmissor = cota.EMISSOR();
        address[3] memory outros = [maria, admin, compliance];
        for (uint256 i = 0; i < outros.length; i++) {
            vm.prank(outros[i]);
            vm.expectRevert(
                abi.encodeWithSelector(
                    IAccessControl.AccessControlUnauthorizedAccount.selector, outros[i], papelEmissor
                )
            );
            cota.emitir(maria, UMA_COTA, REF);
        }
    }

    function test_emitir_zero_reverte() public {
        vm.prank(emissor);
        vm.expectRevert(CotaToken.QuantidadeZero.selector);
        cota.emitir(maria, 0, REF);
    }

    function test_emitir_para_endereco_zero_reverte() public {
        vm.prank(emissor);
        vm.expectRevert(abi.encodeWithSelector(IERC20Errors.ERC20InvalidReceiver.selector, address(0)));
        cota.emitir(address(0), UMA_COTA, REF);
    }

    function test_emitir_para_carteira_bloqueada_reverte() public {
        vm.prank(compliance);
        cota.bloquear(maria, "ordem judicial FICTICIA");

        vm.prank(emissor);
        vm.expectRevert(abi.encodeWithSelector(CotaToken.CarteiraBloqueada.selector, maria));
        cota.emitir(maria, UMA_COTA, REF);
    }

    // ------------------------------------------------------------------ transferência

    function test_transferencia_normal() public {
        _emitir(maria, 10 * UMA_COTA);

        vm.expectEmit(true, true, false, true, address(cota));
        emit IERC20.Transfer(maria, joao, 3 * UMA_COTA);
        vm.prank(maria);
        assertTrue(cota.transfer(joao, 3 * UMA_COTA));

        assertEq(cota.balanceOf(maria), 7 * UMA_COTA);
        assertEq(cota.balanceOf(joao), 3 * UMA_COTA);
    }

    function test_transferencia_acima_do_saldo_reverte() public {
        _emitir(maria, UMA_COTA);
        vm.prank(maria);
        vm.expectRevert(
            abi.encodeWithSelector(IERC20Errors.ERC20InsufficientBalance.selector, maria, UMA_COTA, UMA_COTA + 1)
        );
        cota.transfer(joao, UMA_COTA + 1);
    }

    // ------------------------------------------------------------------ movimento de valor zero

    // Numa rede pública, qualquer pessoa poderia gravar um Transfer de 0 no histórico de outra carteira
    // (transferFrom de 0 não precisa de permissão). O contrato recusa todo movimento de valor zero.

    function test_transfer_de_zero_reverte() public {
        _emitir(maria, 10 * UMA_COTA);
        vm.recordLogs();
        vm.prank(maria);
        vm.expectRevert(CotaToken.QuantidadeZero.selector);
        cota.transfer(joao, 0);
        assertEq(vm.getRecordedLogs().length, 0);
    }

    function test_transfer_de_zero_por_quem_nao_tem_cotas_reverte() public {
        _emitir(maria, 10 * UMA_COTA);
        vm.recordLogs();
        vm.prank(estranho);
        vm.expectRevert(CotaToken.QuantidadeZero.selector);
        cota.transfer(maria, 0);
        assertEq(vm.getRecordedLogs().length, 0);
    }

    function test_transferFrom_de_zero_por_estranho_sem_permissao_reverte() public {
        _emitir(maria, 10 * UMA_COTA);
        assertEq(cota.allowance(maria, estranho), 0);

        vm.recordLogs();
        vm.prank(estranho);
        vm.expectRevert(CotaToken.QuantidadeZero.selector);
        cota.transferFrom(maria, estranho, 0);
        vm.prank(estranho);
        vm.expectRevert(CotaToken.QuantidadeZero.selector);
        cota.transferFrom(maria, joao, 0);
        // Também não dá para forjar um "envio" de quem nunca teve cotas.
        vm.prank(estranho);
        vm.expectRevert(CotaToken.QuantidadeZero.selector);
        cota.transferFrom(joao, maria, 0);

        assertEq(vm.getRecordedLogs().length, 0);
        assertEq(cota.balanceOf(maria), 10 * UMA_COTA);
    }

    function test_transferFrom_de_zero_com_permissao_reverte() public {
        _emitir(maria, 10 * UMA_COTA);
        vm.prank(maria);
        cota.approve(joao, UMA_COTA);
        vm.prank(joao);
        vm.expectRevert(CotaToken.QuantidadeZero.selector);
        cota.transferFrom(maria, pedro, 0);
        assertEq(cota.allowance(maria, joao), UMA_COTA);
    }

    function test_auto_transferencia_de_zero_reverte() public {
        _emitir(maria, 10 * UMA_COTA);
        vm.prank(maria);
        vm.expectRevert(CotaToken.QuantidadeZero.selector);
        cota.transfer(maria, 0);
        vm.prank(estranho);
        vm.expectRevert(CotaToken.QuantidadeZero.selector);
        cota.transfer(estranho, 0);
    }

    function test_auto_transferencia_com_valor_e_permitida() public {
        // Documenta o comportamento: enviar para si mesma é aceito, gera um Transfer e não muda o saldo.
        _emitir(maria, 10 * UMA_COTA);
        vm.expectEmit(true, true, false, true, address(cota));
        emit IERC20.Transfer(maria, maria, 3 * UMA_COTA);
        vm.prank(maria);
        assertTrue(cota.transfer(maria, 3 * UMA_COTA));
        assertEq(cota.balanceOf(maria), 10 * UMA_COTA);
        assertEq(cota.totalSupply(), 10 * UMA_COTA);
    }

    function test_carteira_bloqueada_recebe_CarteiraBloqueada_mesmo_com_valor_zero() public {
        // O bloqueio é conferido antes do valor: a carteira bloqueada sempre vê o mesmo erro.
        _emitir(maria, 10 * UMA_COTA);
        vm.prank(compliance);
        cota.bloquear(maria, "x");
        bytes memory erro = abi.encodeWithSelector(CotaToken.CarteiraBloqueada.selector, maria);

        vm.prank(maria);
        vm.expectRevert(erro);
        cota.transfer(joao, 0);
        vm.prank(maria);
        vm.expectRevert(erro);
        cota.transfer(maria, 0);
        vm.prank(joao);
        vm.expectRevert(erro);
        cota.transfer(maria, 0);
        vm.prank(estranho);
        vm.expectRevert(erro);
        cota.transferFrom(maria, estranho, 0);
        vm.prank(maria);
        vm.expectRevert(erro);
        cota.resgatar(0);
        vm.prank(emissor);
        vm.expectRevert(erro);
        cota.emitir(maria, 0, REF);
    }

    function testFuzz_movimento_de_zero_sempre_reverte_e_nao_gera_log(address quem, address de, address para) public {
        vm.assume(quem != address(0) && de != address(0) && para != address(0));
        _emitir(maria, 10 * UMA_COTA);

        vm.recordLogs();
        vm.prank(quem);
        vm.expectRevert(CotaToken.QuantidadeZero.selector);
        cota.transferFrom(de, para, 0);
        vm.prank(quem);
        vm.expectRevert(CotaToken.QuantidadeZero.selector);
        cota.transfer(para, 0);
        assertEq(vm.getRecordedLogs().length, 0);
    }

    // ------------------------------------------------------------------ bloqueio

    function test_bloquear_emite_evento_e_marca_carteira() public {
        vm.expectEmit(true, false, false, true, address(cota));
        emit CotaToken.Bloqueio(maria, "ordem judicial FICTICIA");

        vm.prank(compliance);
        cota.bloquear(maria, "ordem judicial FICTICIA");
        assertTrue(cota.bloqueada(maria));
    }

    function test_bloquear_com_motivo_vazio_e_permitido() public {
        // Motivo ausente é um "metadado ausente" que o site trata (seção 8, item 3).
        vm.expectEmit(true, false, false, true, address(cota));
        emit CotaToken.Bloqueio(maria, "");
        vm.prank(compliance);
        cota.bloquear(maria, "");
        assertTrue(cota.bloqueada(maria));
    }

    function test_so_compliance_bloqueia_e_desbloqueia() public {
        bytes32 papelCompliance = cota.COMPLIANCE();
        address[3] memory outros = [maria, admin, emissor];
        for (uint256 i = 0; i < outros.length; i++) {
            vm.prank(outros[i]);
            vm.expectRevert(
                abi.encodeWithSelector(
                    IAccessControl.AccessControlUnauthorizedAccount.selector, outros[i], papelCompliance
                )
            );
            cota.bloquear(joao, "x");
        }

        vm.prank(compliance);
        cota.bloquear(joao, "x");
        for (uint256 i = 0; i < outros.length; i++) {
            vm.prank(outros[i]);
            vm.expectRevert(
                abi.encodeWithSelector(
                    IAccessControl.AccessControlUnauthorizedAccount.selector, outros[i], papelCompliance
                )
            );
            cota.desbloquear(joao);
        }
    }

    function test_bloquear_carteira_ja_bloqueada_reverte() public {
        vm.startPrank(compliance);
        cota.bloquear(maria, "primeiro");
        vm.expectRevert(abi.encodeWithSelector(CotaToken.CarteiraJaBloqueada.selector, maria));
        cota.bloquear(maria, "segundo");
        vm.stopPrank();
    }

    function test_bloquear_endereco_zero_reverte() public {
        vm.prank(compliance);
        vm.expectRevert(CotaToken.CarteiraInvalida.selector);
        cota.bloquear(address(0), "x");
    }

    function test_transferencia_de_carteira_bloqueada_reverte() public {
        _emitir(maria, 10 * UMA_COTA);
        vm.prank(compliance);
        cota.bloquear(maria, "ordem judicial FICTICIA");

        vm.prank(maria);
        vm.expectRevert(abi.encodeWithSelector(CotaToken.CarteiraBloqueada.selector, maria));
        cota.transfer(joao, UMA_COTA);
        assertEq(cota.balanceOf(maria), 10 * UMA_COTA);
    }

    function test_transferencia_para_carteira_bloqueada_reverte() public {
        _emitir(maria, 10 * UMA_COTA);
        vm.prank(compliance);
        cota.bloquear(joao, "suspeita FICTICIA");

        vm.prank(maria);
        vm.expectRevert(abi.encodeWithSelector(CotaToken.CarteiraBloqueada.selector, joao));
        cota.transfer(joao, UMA_COTA);
    }

    function test_carteira_bloqueada_pode_aprovar_mas_ninguem_tira_dela() public {
        _emitir(maria, 10 * UMA_COTA);
        vm.prank(compliance);
        cota.bloquear(maria, "x");

        // approve não move cotas, então é permitido.
        vm.prank(maria);
        assertTrue(cota.approve(joao, UMA_COTA));

        vm.prank(joao);
        vm.expectRevert(abi.encodeWithSelector(CotaToken.CarteiraBloqueada.selector, maria));
        cota.transferFrom(maria, pedro, UMA_COTA);
    }

    function test_gastador_bloqueado_nao_usa_transferFrom() public {
        _emitir(maria, 10 * UMA_COTA);
        vm.prank(maria);
        cota.approve(joao, UMA_COTA);
        vm.prank(compliance);
        cota.bloquear(joao, "x");

        vm.prank(joao);
        vm.expectRevert(abi.encodeWithSelector(CotaToken.CarteiraBloqueada.selector, joao));
        cota.transferFrom(maria, pedro, UMA_COTA);
    }

    function test_transferFrom_normal() public {
        _emitir(maria, 10 * UMA_COTA);
        vm.prank(maria);
        cota.approve(joao, 2 * UMA_COTA);
        vm.prank(joao);
        assertTrue(cota.transferFrom(maria, pedro, 2 * UMA_COTA));
        assertEq(cota.balanceOf(pedro), 2 * UMA_COTA);
        assertEq(cota.allowance(maria, joao), 0);
    }

    // ------------------------------------------------------------------ desbloqueio

    function test_desbloquear_emite_evento_e_libera_transferencia() public {
        _emitir(maria, 10 * UMA_COTA);
        vm.prank(compliance);
        cota.bloquear(maria, "x");

        vm.expectEmit(true, false, false, true, address(cota));
        emit CotaToken.Desbloqueio(maria);
        vm.prank(compliance);
        cota.desbloquear(maria);
        assertFalse(cota.bloqueada(maria));

        vm.prank(maria);
        cota.transfer(joao, UMA_COTA);
        assertEq(cota.balanceOf(joao), UMA_COTA);
    }

    function test_desbloquear_carteira_nao_bloqueada_reverte() public {
        vm.prank(compliance);
        vm.expectRevert(abi.encodeWithSelector(CotaToken.CarteiraNaoBloqueada.selector, maria));
        cota.desbloquear(maria);
    }

    // ------------------------------------------------------------------ resgate

    function test_resgatar_queima_e_gera_transfer_e_resgate() public {
        _emitir(maria, 10 * UMA_COTA);

        vm.expectEmit(true, true, false, true, address(cota));
        emit IERC20.Transfer(maria, address(0), 4 * UMA_COTA);
        vm.expectEmit(true, false, false, true, address(cota));
        emit CotaToken.Resgate(maria, 4 * UMA_COTA);

        vm.prank(maria);
        cota.resgatar(4 * UMA_COTA);

        assertEq(cota.balanceOf(maria), 6 * UMA_COTA);
        assertEq(cota.totalSupply(), 6 * UMA_COTA);
    }

    function test_resgate_tem_dois_logs_na_mesma_transacao_na_ordem_transfer_resgate() public {
        _emitir(maria, 10 * UMA_COTA);
        vm.recordLogs();
        vm.prank(maria);
        cota.resgatar(UMA_COTA);
        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 2);
        assertEq(logs[0].topics[0], IERC20.Transfer.selector);
        assertEq(logs[0].topics[2], bytes32(0)); // para: endereço zero
        assertEq(logs[1].topics[0], CotaToken.Resgate.selector);
        assertEq(logs[1].topics[1], bytes32(uint256(uint160(maria))));
        assertEq(abi.decode(logs[1].data, (uint256)), UMA_COTA);
    }

    function test_resgatar_zero_reverte() public {
        vm.prank(maria);
        vm.expectRevert(CotaToken.QuantidadeZero.selector);
        cota.resgatar(0);
    }

    function test_resgatar_acima_do_saldo_reverte() public {
        _emitir(maria, UMA_COTA);
        vm.prank(maria);
        vm.expectRevert(
            abi.encodeWithSelector(IERC20Errors.ERC20InsufficientBalance.selector, maria, UMA_COTA, 2 * UMA_COTA)
        );
        cota.resgatar(2 * UMA_COTA);
    }

    function test_carteira_bloqueada_nao_resgata() public {
        _emitir(maria, 10 * UMA_COTA);
        vm.prank(compliance);
        cota.bloquear(maria, "x");
        vm.prank(maria);
        vm.expectRevert(abi.encodeWithSelector(CotaToken.CarteiraBloqueada.selector, maria));
        cota.resgatar(UMA_COTA);
    }

    // ------------------------------------------------------------------ fuzz

    function testFuzz_emitir_transferir_resgatar_conserva_cotas(uint256 emitido, uint256 enviado, uint256 resgatado)
        public
    {
        emitido = bound(emitido, 1, type(uint128).max);
        enviado = bound(enviado, 1, emitido); // zero é recusado (testes de "movimento de valor zero")
        resgatado = bound(resgatado, 1, emitido);

        _emitir(maria, emitido);
        vm.prank(maria);
        assertTrue(cota.transfer(joao, enviado));
        assertEq(cota.balanceOf(joao), enviado);
        assertEq(cota.balanceOf(maria) + cota.balanceOf(joao), emitido);

        // Resgata do saldo que ficou com a Maria, se houver.
        uint256 saldoMaria = cota.balanceOf(maria);
        if (saldoMaria > 0) {
            uint256 r = bound(resgatado, 1, saldoMaria);
            vm.prank(maria);
            cota.resgatar(r);
            assertEq(cota.totalSupply(), emitido - r);
        }
        assertEq(cota.totalSupply(), cota.balanceOf(maria) + cota.balanceOf(joao));
    }

    // ------------------------------------------------------------------ apoio

    function _emitir(address para, uint256 qtd) internal {
        vm.prank(emissor);
        cota.emitir(para, qtd, REF);
    }

    function _conferirRoleGranted(Vm.Log memory log, address contrato, bytes32 papel, address conta, address quem)
        internal
        pure
    {
        assertEq(log.emitter, contrato);
        assertEq(log.topics.length, 4);
        assertEq(log.topics[0], IAccessControl.RoleGranted.selector);
        assertEq(log.topics[1], papel);
        assertEq(log.topics[2], bytes32(uint256(uint160(conta))));
        assertEq(log.topics[3], bytes32(uint256(uint160(quem))));
        assertEq(log.data.length, 0);
    }
}
