// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, Vm, stdStorage, StdStorage} from "forge-std/Test.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {ValorCota} from "../src/ValorCota.sol";

/// Funções de consulta do ValorCota, copiadas da seção 6.1 do CLAUDE.md (ADR 0023).
/// É assim que o navegador lê o contrato (eth_call); os testes chamam por aqui para garantir a mesma interface.
interface IValorCotaConsulta {
    function versaoAtual(uint64 snapshotId) external view returns (uint32);
    function valorDe(uint64 snapshotId, uint32 versao)
        external
        view
        returns (string memory dataISO, uint256 precoCotaUSD6, uint256 cambioBRLporUSD6);
    function motivoDe(uint64 snapshotId, uint32 versao) external view returns (string memory);
    function ultimoSnapshot() external view returns (uint64);
}

/// Testes do ValorCota (seções 3.2, 4.5, 5.2, 6.1, 6.3 e 8 item 7 do CLAUDE.md). Escritos antes do contrato.
/// Valores com 6 casas decimais: US$ 10,20 = 10_200_000 e R$ 5,00 por dólar = 5_000_000. Tudo FICTÍCIO.
contract ValorCotaTest is Test {
    using stdStorage for StdStorage;

    ValorCota internal valor;
    IValorCotaConsulta internal consulta;

    address internal admin = makeAddr("admin");
    address internal intruso = makeAddr("intruso");

    uint64 internal constant FOTO = 1;
    string internal constant DATA = "2026-12-02";
    uint256 internal constant PRECO = 10_200_000; // US$ 10,20
    uint256 internal constant CAMBIO = 5_000_000; // R$ 5,00 por dólar
    string internal constant MOTIVO = "FICTICIO: preco corrigido pela gestora";

    function setUp() public {
        valor = new ValorCota(admin);
        consulta = IValorCotaConsulta(address(valor));
    }

    // ------------------------------------------------------------------ ajudantes

    function _publicar(uint64 id, string memory data, uint256 preco, uint256 cambio) internal {
        vm.prank(admin);
        valor.publicar(id, data, preco, cambio);
    }

    function _corrigir(uint64 id, uint256 preco, uint256 cambio, string memory motivo) internal {
        vm.prank(admin);
        valor.corrigir(id, preco, cambio, motivo);
    }

    function _confere(uint64 id, uint32 versao, string memory data, uint256 preco, uint256 cambio) internal view {
        (string memory d, uint256 p, uint256 c) = consulta.valorDe(id, versao);
        assertEq(d, data, "dataISO");
        assertEq(p, preco, "precoCotaUSD6");
        assertEq(c, cambio, "cambioBRLporUSD6");
    }

    function _confereVazio(uint64 id, uint32 versao) internal view {
        _confere(id, versao, "", 0, 0);
    }

    function _foraDeOrdem(uint64 id, uint64 esperado) internal pure returns (bytes memory) {
        return abi.encodeWithSelector(ValorCota.SnapshotForaDeOrdem.selector, id, esperado);
    }

    function _semPapel(address quem) internal pure returns (bytes memory) {
        return abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, quem, bytes32(0));
    }

    /// Faz de conta que as fotos de 1 até `ultimo` já foram publicadas, escrevendo direto no armazenamento.
    /// Só serve para testar números de foto grandes, que na fila de verdade levariam bilhões de publicações.
    function _pularFilaAte(uint64 ultimo) internal {
        stdstore.target(address(valor)).sig("ultimoSnapshot()").checked_write(uint256(ultimo));
        assertEq(consulta.ultimoSnapshot(), ultimo);
    }

    function _confereMotivo(uint64 id, uint32 versao, string memory motivo) internal view {
        assertEq(consulta.motivoDe(id, versao), motivo, "motivoDe");
    }

    /// Mínimo em unidades de cota da seção 4.5, calculado só no teste (o contrato não faz essa conta).
    function _minimo(uint256 valorBRL6, uint256 preco, uint256 cambio) internal pure returns (uint256) {
        uint256 divisor = preco * cambio;
        return (valorBRL6 * 1e12 + divisor - 1) / divisor;
    }

    // ------------------------------------------------------------------ básico e interface

    function test_papel_admin_inicial() public view {
        assertEq(valor.ADMIN(), valor.DEFAULT_ADMIN_ROLE());
        assertTrue(valor.hasRole(valor.ADMIN(), admin));
        // Quem publica o contrato não fica com papel nenhum por acidente.
        assertFalse(valor.hasRole(valor.ADMIN(), address(this)));
    }

    function test_construtor_recusa_endereco_zero() public {
        vm.expectRevert(ValorCota.CarteiraInvalida.selector);
        new ValorCota(address(0));
    }

    function test_assinaturas_iguais_as_da_secao_6_1() public pure {
        assertEq(ValorCota.versaoAtual.selector, bytes4(keccak256("versaoAtual(uint64)")));
        assertEq(ValorCota.valorDe.selector, bytes4(keccak256("valorDe(uint64,uint32)")));
        assertEq(ValorCota.motivoDe.selector, bytes4(keccak256("motivoDe(uint64,uint32)")));
        assertEq(ValorCota.ultimoSnapshot.selector, bytes4(keccak256("ultimoSnapshot()")));
        assertEq(ValorCota.publicar.selector, bytes4(keccak256("publicar(uint64,string,uint256,uint256)")));
        assertEq(ValorCota.corrigir.selector, bytes4(keccak256("corrigir(uint64,uint256,uint256,string)")));
        assertEq(ValorCota.ValorPublicado.selector, keccak256("ValorPublicado(uint64,uint32,string,uint256,uint256)"));
        assertEq(ValorCota.ValorCorrigido.selector, keccak256("ValorCorrigido(uint64,uint32,uint256,uint256,string)"));
    }

    function test_erro_de_foto_fora_de_ordem_e_o_mesmo_do_Cadeados() public pure {
        // Mesmo nome e mesmos argumentos do erro do Cadeados: o site trata os dois contratos com um código só.
        assertEq(ValorCota.SnapshotForaDeOrdem.selector, bytes4(keccak256("SnapshotForaDeOrdem(uint64,uint64)")));
        assertEq(ValorCota.SnapshotForaDeOrdem.selector, bytes4(0x6e67f889));
    }

    function test_nada_publicado_versao_zero_e_valor_vazio() public view {
        assertEq(consulta.ultimoSnapshot(), 0);
        assertEq(consulta.versaoAtual(FOTO), 0);
        _confereVazio(FOTO, 0);
        _confereVazio(FOTO, 1);
    }

    // ------------------------------------------------------------------ publicar

    function test_publicar_cria_versao_1_e_emite_evento() public {
        vm.expectEmit(address(valor));
        emit ValorCota.ValorPublicado(FOTO, 1, DATA, PRECO, CAMBIO);
        _publicar(FOTO, DATA, PRECO, CAMBIO);

        assertEq(consulta.versaoAtual(FOTO), 1);
        _confere(FOTO, 1, DATA, PRECO, CAMBIO);
    }

    function test_evento_publicado_tem_so_o_snapshot_indexado() public {
        // O indexador filtra por snapshotId (topic 1) e decodifica o resto dos dados.
        vm.recordLogs();
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(logs.length, 1);
        assertEq(logs[0].emitter, address(valor));
        assertEq(logs[0].topics.length, 2);
        assertEq(logs[0].topics[0], ValorCota.ValorPublicado.selector);
        assertEq(logs[0].topics[1], bytes32(uint256(FOTO)));
        (uint32 versao, string memory data, uint256 preco, uint256 cambio) =
            abi.decode(logs[0].data, (uint32, string, uint256, uint256));
        assertEq(versao, 1);
        assertEq(data, DATA);
        assertEq(preco, PRECO);
        assertEq(cambio, CAMBIO);
    }

    function test_publicar_so_admin() public {
        bytes32 papel = valor.ADMIN();
        vm.prank(intruso);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, intruso, papel)
        );
        valor.publicar(FOTO, DATA, PRECO, CAMBIO);
        assertEq(consulta.versaoAtual(FOTO), 0);
    }

    function test_admin_pode_dar_o_papel_a_outro_publicador() public {
        address robo = makeAddr("robo da gestora");
        bytes32 papel = valor.ADMIN();
        vm.prank(admin);
        valor.grantRole(papel, robo);

        vm.prank(robo);
        valor.publicar(FOTO, DATA, PRECO, CAMBIO);
        assertEq(consulta.versaoAtual(FOTO), 1);

        vm.prank(admin);
        valor.revokeRole(papel, robo);
        vm.prank(robo);
        vm.expectRevert(abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, robo, papel));
        valor.publicar(FOTO + 1, DATA, PRECO, CAMBIO);
    }

    function test_publicar_de_novo_o_mesmo_snapshot_reverte_e_nao_sobrescreve() public {
        _publicar(FOTO, DATA, PRECO, CAMBIO);

        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ValorCota.SnapshotJaPublicado.selector, FOTO));
        valor.publicar(FOTO, "2026-12-03", PRECO + 1, CAMBIO + 1);

        // Mesmo com os mesmos valores: para mudar, só com corrigir.
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ValorCota.SnapshotJaPublicado.selector, FOTO));
        valor.publicar(FOTO, DATA, PRECO, CAMBIO);

        assertEq(consulta.versaoAtual(FOTO), 1);
        _confere(FOTO, 1, DATA, PRECO, CAMBIO);
    }

    function test_publicar_depois_de_corrigir_tambem_reverte() public {
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        _corrigir(FOTO, PRECO + 1, CAMBIO, MOTIVO);
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ValorCota.SnapshotJaPublicado.selector, FOTO));
        valor.publicar(FOTO, DATA, PRECO, CAMBIO);
        assertEq(consulta.versaoAtual(FOTO), 2);
    }

    function test_publicar_continua_recusado_depois_de_45_correcoes() public {
        // Histórico longo: a recusa não pode depender de a versão atual ser pequena.
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        for (uint256 i = 1; i <= 45; i++) {
            _corrigir(FOTO, PRECO + i, CAMBIO + 2 * i, MOTIVO);
        }
        assertEq(consulta.versaoAtual(FOTO), 46);

        // Nem com valores novos, nem com os da versão 1, nem com os da versão atual.
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ValorCota.SnapshotJaPublicado.selector, FOTO));
        valor.publicar(FOTO, "2026-12-03", 77_000_000, 6_000_000);
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ValorCota.SnapshotJaPublicado.selector, FOTO));
        valor.publicar(FOTO, DATA, PRECO, CAMBIO);
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ValorCota.SnapshotJaPublicado.selector, FOTO));
        valor.publicar(FOTO, DATA, PRECO + 45, CAMBIO + 90);

        // Nada foi reescrito: a versão continua 46 e as versões 1, 45 e 46 são as mesmas. A fila não andou.
        assertEq(consulta.versaoAtual(FOTO), 46);
        assertEq(consulta.ultimoSnapshot(), FOTO);
        _confere(FOTO, 1, DATA, PRECO, CAMBIO);
        _confere(FOTO, 45, DATA, PRECO + 44, CAMBIO + 88);
        _confere(FOTO, 46, DATA, PRECO + 45, CAMBIO + 90);
        _confereVazio(FOTO, 47);
    }

    function test_publicar_snapshot_zero_reverte() public {
        // Zero fica reservado para "nenhum snapshot", como em Cadeados. A fila começa na foto 1,
        // então a foto 0 é sempre fora de ordem.
        vm.prank(admin);
        vm.expectRevert(_foraDeOrdem(0, 1));
        valor.publicar(0, DATA, PRECO, CAMBIO);

        _publicar(1, DATA, PRECO, CAMBIO);
        vm.prank(admin);
        vm.expectRevert(_foraDeOrdem(0, 2));
        valor.publicar(0, DATA, PRECO, CAMBIO);

        assertEq(consulta.versaoAtual(0), 0);
        _confereVazio(0, 1);
        assertEq(consulta.ultimoSnapshot(), 1);
    }

    // ------------------------------------------------------------------ fila das fotos (ultimoSnapshot)

    function test_ultimoSnapshot_comeca_em_zero_e_sobe_de_1_em_1() public {
        assertEq(consulta.ultimoSnapshot(), 0);
        for (uint64 id = 1; id <= 6; id++) {
            _publicar(id, DATA, PRECO + id, CAMBIO);
            assertEq(consulta.ultimoSnapshot(), id);
            assertEq(consulta.versaoAtual(id), 1);
            assertEq(consulta.versaoAtual(id + 1), 0);
        }
    }

    function test_publicar_pulando_foto_reverte() public {
        // Nada publicado: só a foto 1 entra.
        vm.prank(admin);
        vm.expectRevert(_foraDeOrdem(2, 1));
        valor.publicar(2, DATA, PRECO, CAMBIO);
        vm.prank(admin);
        vm.expectRevert(_foraDeOrdem(type(uint64).max, 1));
        valor.publicar(type(uint64).max, DATA, PRECO, CAMBIO);
        assertEq(consulta.ultimoSnapshot(), 0);

        _publicar(1, DATA, PRECO, CAMBIO);
        _publicar(2, DATA, PRECO, CAMBIO);

        // Com a 1 e a 2 publicadas: só a foto 3 entra. O erro diz qual era a esperada.
        vm.prank(admin);
        vm.expectRevert(_foraDeOrdem(4, 3));
        valor.publicar(4, DATA, PRECO, CAMBIO);
        vm.prank(admin);
        vm.expectRevert(_foraDeOrdem(5, 3));
        valor.publicar(5, DATA, PRECO, CAMBIO);

        // Nada foi gravado nas fotos recusadas, e a fila não andou.
        assertEq(consulta.ultimoSnapshot(), 2);
        assertEq(consulta.versaoAtual(4), 0);
        _confereVazio(4, 1);
        assertEq(consulta.versaoAtual(5), 0);

        // A foto 4 só entra depois da 3.
        _publicar(3, DATA, PRECO, CAMBIO);
        _publicar(4, DATA, PRECO, CAMBIO);
        assertEq(consulta.ultimoSnapshot(), 4);
    }

    function test_ordem_das_conferencias_do_publicar() public {
        _publicar(1, DATA, PRECO, CAMBIO);
        _publicar(2, DATA, PRECO, CAMBIO);

        // 1. Papel, antes de tudo: quem não é ADMIN recebe sempre o erro de papel.
        vm.prank(intruso);
        vm.expectRevert(_semPapel(intruso));
        valor.publicar(1, DATA, PRECO, CAMBIO); // já publicada
        vm.prank(intruso);
        vm.expectRevert(_semPapel(intruso));
        valor.publicar(0, "ruim", 0, 0); // foto zero, valor zero e data ruim
        vm.prank(intruso);
        vm.expectRevert(_semPapel(intruso));
        valor.publicar(7, DATA, PRECO, CAMBIO); // com buraco
        vm.prank(intruso);
        vm.expectRevert(_semPapel(intruso));
        valor.publicar(3, DATA, PRECO, CAMBIO); // a próxima da fila, tudo certo, menos o papel

        // 2. Foto já publicada, antes da ordem, do valor e da data.
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ValorCota.SnapshotJaPublicado.selector, uint64(1)));
        valor.publicar(1, "ruim", 0, 0);
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ValorCota.SnapshotJaPublicado.selector, uint64(2)));
        valor.publicar(2, DATA, PRECO, CAMBIO);

        // 3. Foto zero ou com buraco, antes do valor e da data.
        vm.prank(admin);
        vm.expectRevert(_foraDeOrdem(0, 3));
        valor.publicar(0, "ruim", 0, 0);
        vm.prank(admin);
        vm.expectRevert(_foraDeOrdem(4, 3));
        valor.publicar(4, "ruim", 0, 0);

        // 4. Na foto certa: o valor, depois a data.
        vm.prank(admin);
        vm.expectRevert(ValorCota.ValorZero.selector);
        valor.publicar(3, "ruim", 0, CAMBIO);
        vm.prank(admin);
        vm.expectRevert(ValorCota.ValorZero.selector);
        valor.publicar(3, "ruim", PRECO, 0);
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ValorCota.DataInvalida.selector, "ruim"));
        valor.publicar(3, "ruim", PRECO, CAMBIO);

        assertEq(consulta.ultimoSnapshot(), 2);
    }

    function test_publicacao_recusada_nao_avanca_a_fila() public {
        _publicar(1, DATA, PRECO, CAMBIO);

        // A foto 2 é recusada por papel, por valor e por data. Nenhuma dessas recusas pode "gastar" o número.
        vm.prank(intruso);
        vm.expectRevert(_semPapel(intruso));
        valor.publicar(2, DATA, PRECO, CAMBIO);
        vm.prank(admin);
        vm.expectRevert(ValorCota.ValorZero.selector);
        valor.publicar(2, DATA, 0, CAMBIO);
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ValorCota.DataInvalida.selector, "2026-02-30"));
        valor.publicar(2, "2026-02-30", PRECO, CAMBIO);
        assertEq(consulta.ultimoSnapshot(), 1);
        assertEq(consulta.versaoAtual(2), 0);

        // A foto 3 continua fora de ordem, e a 2 entra normalmente.
        vm.prank(admin);
        vm.expectRevert(_foraDeOrdem(3, 2));
        valor.publicar(3, DATA, PRECO, CAMBIO);
        _publicar(2, "2026-12-03", PRECO + 1, CAMBIO);
        assertEq(consulta.ultimoSnapshot(), 2);
        _confere(2, 1, "2026-12-03", PRECO + 1, CAMBIO);
    }

    function test_corrigir_vale_para_qualquer_foto_publicada_e_nao_mexe_na_fila() public {
        _publicar(1, "2026-12-01", PRECO, CAMBIO);
        _publicar(2, "2026-12-02", PRECO, CAMBIO);
        _publicar(3, "2026-12-03", PRECO, CAMBIO);

        // Fora de ordem de propósito: a mais antiga, a mais nova, a do meio e a mais antiga de novo.
        _corrigir(1, PRECO + 1, CAMBIO, "FICTICIO: foto 1, primeira correcao");
        _corrigir(3, PRECO + 3, CAMBIO, "FICTICIO: foto 3");
        _corrigir(2, PRECO + 2, CAMBIO, "FICTICIO: foto 2");
        _corrigir(1, PRECO + 11, CAMBIO, "FICTICIO: foto 1, segunda correcao");

        assertEq(consulta.ultimoSnapshot(), 3);
        assertEq(consulta.versaoAtual(1), 3);
        assertEq(consulta.versaoAtual(2), 2);
        assertEq(consulta.versaoAtual(3), 2);
        _confere(1, 3, "2026-12-01", PRECO + 11, CAMBIO);
        _confere(2, 2, "2026-12-02", PRECO + 2, CAMBIO);
        _confere(3, 2, "2026-12-03", PRECO + 3, CAMBIO);
        _confereMotivo(1, 2, "FICTICIO: foto 1, primeira correcao");
        _confereMotivo(1, 3, "FICTICIO: foto 1, segunda correcao");
        _confereMotivo(2, 2, "FICTICIO: foto 2");
        _confereMotivo(3, 2, "FICTICIO: foto 3");

        // Corrigir a foto que ainda não existe continua recusado, e a fila segue da 4.
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ValorCota.SnapshotNaoPublicado.selector, uint64(4)));
        valor.corrigir(4, PRECO, CAMBIO, MOTIVO);
        _publicar(4, "2026-12-04", PRECO, CAMBIO);
        assertEq(consulta.ultimoSnapshot(), 4);
    }

    /// Com `publicadas` fotos na fila, a única publicação aceita é a da foto seguinte.
    function testFuzz_publicar_so_aceita_a_proxima_foto(uint64 id, uint8 publicadas, bool perto) public {
        uint64 n = uint64(bound(publicadas, 0, 5));
        if (perto) id = uint64(bound(id, 0, n + 2));
        for (uint64 i = 1; i <= n; i++) {
            _publicar(i, DATA, PRECO, CAMBIO);
        }

        if (id >= 1 && id <= n) {
            vm.prank(admin);
            vm.expectRevert(abi.encodeWithSelector(ValorCota.SnapshotJaPublicado.selector, id));
            valor.publicar(id, DATA, PRECO + 1, CAMBIO);
            assertEq(consulta.ultimoSnapshot(), n);
        } else if (id == n + 1) {
            vm.expectEmit(address(valor));
            emit ValorCota.ValorPublicado(id, 1, DATA, PRECO + 1, CAMBIO);
            _publicar(id, DATA, PRECO + 1, CAMBIO);
            assertEq(consulta.ultimoSnapshot(), n + 1);
            _confere(id, 1, DATA, PRECO + 1, CAMBIO);
        } else {
            vm.prank(admin);
            vm.expectRevert(_foraDeOrdem(id, n + 1));
            valor.publicar(id, DATA, PRECO + 1, CAMBIO);
            assertEq(consulta.ultimoSnapshot(), n);
            assertEq(consulta.versaoAtual(id), 0);
        }
        // As fotos já publicadas não mudam em nenhum dos casos.
        for (uint64 i = 1; i <= n; i++) {
            assertEq(consulta.versaoAtual(i), 1);
            _confere(i, 1, DATA, PRECO, CAMBIO);
        }
    }

    function test_publicar_preco_zero_reverte() public {
        vm.prank(admin);
        vm.expectRevert(ValorCota.ValorZero.selector);
        valor.publicar(FOTO, DATA, 0, CAMBIO);
        assertEq(consulta.versaoAtual(FOTO), 0);
    }

    function test_publicar_cambio_zero_reverte() public {
        vm.prank(admin);
        vm.expectRevert(ValorCota.ValorZero.selector);
        valor.publicar(FOTO, DATA, PRECO, 0);
        assertEq(consulta.versaoAtual(FOTO), 0);
    }

    function test_publicar_os_dois_zero_reverte() public {
        vm.prank(admin);
        vm.expectRevert(ValorCota.ValorZero.selector);
        valor.publicar(FOTO, DATA, 0, 0);
    }

    function test_snapshots_sao_independentes() public {
        _publicar(1, "2026-12-01", 10_000_000, 5_100_000);
        _publicar(2, "2026-12-02", 10_200_000, 5_000_000);
        _corrigir(2, 10_300_000, 5_000_000, MOTIVO);

        assertEq(consulta.versaoAtual(1), 1);
        assertEq(consulta.versaoAtual(2), 2);
        _confere(1, 1, "2026-12-01", 10_000_000, 5_100_000);
        _confereVazio(1, 2);
        _confere(2, 1, "2026-12-02", 10_200_000, 5_000_000);
        _confere(2, 2, "2026-12-02", 10_300_000, 5_000_000);
    }

    function test_snapshot_id_maximo_funciona() public {
        // A fila de verdade nunca chega aqui; o teste pula a fila para conferir que o número maior cabe.
        uint64 maior = type(uint64).max;
        _pularFilaAte(maior - 1);
        _publicar(maior, DATA, PRECO, CAMBIO);
        _corrigir(maior, PRECO, CAMBIO + 1, MOTIVO);
        assertEq(consulta.ultimoSnapshot(), maior);
        assertEq(consulta.versaoAtual(maior), 2);
        _confere(maior, 2, DATA, PRECO, CAMBIO + 1);
        _confereMotivo(maior, 2, MOTIVO);
    }

    // ------------------------------------------------------------------ data

    function _deveAceitar(uint64 id, string memory data) internal {
        _publicar(id, data, PRECO, CAMBIO);
        _confere(id, 1, data, PRECO, CAMBIO);
    }

    function _deveRecusar(string memory data) internal {
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ValorCota.DataInvalida.selector, data));
        valor.publicar(FOTO, data, PRECO, CAMBIO);
    }

    function test_datas_validas_sao_aceitas() public {
        _deveAceitar(1, "2026-12-02");
        _deveAceitar(2, "2026-01-01");
        _deveAceitar(3, "2026-12-31");
        _deveAceitar(4, "2026-04-30"); // mês de 30 dias, último dia
        _deveAceitar(5, "2026-02-28");
        _deveAceitar(6, "2024-02-29"); // bissexto
        _deveAceitar(7, "2000-02-29"); // múltiplo de 400 é bissexto
        _deveAceitar(8, "0000-01-01"); // menor ano com 4 dígitos
        _deveAceitar(9, "9999-12-31"); // maior ano com 4 dígitos
    }

    function test_datas_fora_do_calendario_sao_recusadas() public {
        _deveRecusar("2026-02-29"); // 2026 não é bissexto
        _deveRecusar("1900-02-29"); // múltiplo de 100 e não de 400 não é bissexto
        _deveRecusar("2024-02-30");
        _deveRecusar("2026-04-31");
        _deveRecusar("2026-06-31");
        _deveRecusar("2026-09-31");
        _deveRecusar("2026-11-31");
        _deveRecusar("2026-01-32");
        _deveRecusar("2026-01-00"); // dia zero
        _deveRecusar("2026-00-10"); // mês zero
        _deveRecusar("2026-13-01"); // mês 13
        _deveRecusar("2026-99-99");
        assertEq(consulta.versaoAtual(FOTO), 0);
    }

    function test_datas_com_formato_errado_sao_recusadas() public {
        _deveRecusar(""); // vazia
        _deveRecusar("2026-12-2"); // 9 caracteres
        _deveRecusar("2026-12-020"); // 11 caracteres
        _deveRecusar("2026-12-02T00:00:00Z"); // só a data, sem hora
        _deveRecusar("20261202"); // sem hífens
        _deveRecusar("2026/12/02");
        _deveRecusar("2026_12_02");
        _deveRecusar("02-12-2026"); // dia-mês-ano
        _deveRecusar("2026-1-020"); // hífen fora do lugar
        _deveRecusar("2026-12-0a"); // letra
        _deveRecusar("2026-12-0/"); // caractere logo antes do '0' na tabela ASCII
        _deveRecusar("2026-12-0:"); // caractere logo depois do '9' na tabela ASCII
        _deveRecusar(" 2026-12-0"); // espaço
        _deveRecusar("+026-12-02");
        _deveRecusar("-026-12-02");
        _deveRecusar("2026--12-0");
        _deveRecusar(string(abi.encodePacked(hex"323032362d31322d30b9"))); // byte fora do ASCII no fim
        _deveRecusar(string(abi.encodePacked(hex"323032362d31322d3000"))); // byte zero no fim
        assertEq(consulta.versaoAtual(FOTO), 0);
    }

    /// Uma falha de cada vez. Com os dois separadores errados ao mesmo tempo, um teste passa mesmo que o
    /// contrato confira só um deles; aqui cada hífen é conferido sozinho.
    function test_datas_com_um_so_separador_errado_sao_recusadas() public {
        _deveRecusar("2026/12-02"); // só o primeiro separador errado
        _deveRecusar("2026-12/02"); // só o segundo separador errado
        _deveRecusar("2026012-02"); // dígito no lugar do primeiro hífen
        _deveRecusar("2026-12002"); // dígito no lugar do segundo hífen
        _deveRecusar("2026 12-02");
        _deveRecusar("2026-12 02");
        _deveRecusar("2026,12-02"); // caractere logo antes do '-' na tabela ASCII
        _deveRecusar("2026-12.02"); // caractere logo depois do '-' na tabela ASCII
        _deveRecusar("2026-1-002"); // segundo hífen uma posição antes
        _deveRecusar("2026-120-2"); // segundo hífen uma posição depois
        _deveRecusar("202-612-02"); // primeiro hífen uma posição antes
        _deveRecusar("20261-2-02"); // primeiro hífen uma posição depois
        assertEq(consulta.versaoAtual(FOTO), 0);
    }

    /// Parte de uma data válida e estraga uma posição por vez, com vários caracteres que não servem ali.
    function test_data_valida_com_um_caractere_trocado_e_recusada() public {
        bytes memory ruins = abi.encodePacked("x /:.,_+T", bytes1(0x00), bytes1(0x80), bytes1(0xff));
        for (uint256 pos = 0; pos < 10; pos++) {
            for (uint256 k = 0; k < ruins.length; k++) {
                bytes memory b = bytes(DATA);
                b[pos] = ruins[k];
                _deveRecusar(string(b));
            }
            // No lugar de um hífen, nem dígito serve; no lugar de um dígito, nem hífen.
            bytes memory troca = bytes(DATA);
            troca[pos] = (pos == 4 || pos == 7) ? bytes1("1") : bytes1("-");
            _deveRecusar(string(troca));
        }
        assertEq(consulta.versaoAtual(FOTO), 0);
    }

    // ------------------------------------------------------------------ corrigir

    function test_corrigir_cria_versao_2_e_emite_evento() public {
        _publicar(FOTO, DATA, PRECO, CAMBIO);

        vm.expectEmit(address(valor));
        emit ValorCota.ValorCorrigido(FOTO, 2, 10_500_000, 5_100_000, MOTIVO);
        _corrigir(FOTO, 10_500_000, 5_100_000, MOTIVO);

        assertEq(consulta.versaoAtual(FOTO), 2);
        _confere(FOTO, 2, DATA, 10_500_000, 5_100_000);
        _confere(FOTO, 1, DATA, PRECO, CAMBIO); // a versão 1 continua lá
    }

    function test_evento_corrigido_tem_so_o_snapshot_indexado() public {
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        vm.recordLogs();
        _corrigir(FOTO, PRECO, 5_100_000, MOTIVO);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(logs.length, 1);
        assertEq(logs[0].emitter, address(valor));
        assertEq(logs[0].topics.length, 2);
        assertEq(logs[0].topics[0], ValorCota.ValorCorrigido.selector);
        assertEq(logs[0].topics[1], bytes32(uint256(FOTO)));
        (uint32 versao, uint256 preco, uint256 cambio, string memory motivo) =
            abi.decode(logs[0].data, (uint32, uint256, uint256, string));
        assertEq(versao, 2);
        assertEq(preco, PRECO);
        assertEq(cambio, 5_100_000);
        assertEq(motivo, MOTIVO);
    }

    function test_corrigir_mantem_a_data_original() public {
        _publicar(FOTO, "2026-11-30", PRECO, CAMBIO);
        _corrigir(FOTO, PRECO + 1, CAMBIO, MOTIVO);
        (string memory data,,) = consulta.valorDe(FOTO, 2);
        assertEq(data, "2026-11-30");
    }

    function test_historico_v1_v2_v3_legiveis_depois_de_varias_correcoes() public {
        _publicar(FOTO, DATA, 10_200_000, 5_000_000);
        _corrigir(FOTO, 10_250_000, 5_000_000, "FICTICIO: preco errado na v1");
        _corrigir(FOTO, 10_250_000, 4_980_000, "FICTICIO: cambio errado na v2");

        assertEq(consulta.versaoAtual(FOTO), 3);
        _confere(FOTO, 1, DATA, 10_200_000, 5_000_000);
        _confere(FOTO, 2, DATA, 10_250_000, 5_000_000);
        _confere(FOTO, 3, DATA, 10_250_000, 4_980_000);
        _confereVazio(FOTO, 0);
        _confereVazio(FOTO, 4);
    }

    function test_corrigir_so_admin() public {
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        bytes32 papel = valor.ADMIN();
        vm.prank(intruso);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, intruso, papel)
        );
        valor.corrigir(FOTO, PRECO + 1, CAMBIO, MOTIVO);
        assertEq(consulta.versaoAtual(FOTO), 1);
    }

    function test_corrigir_snapshot_nao_publicado_reverte() public {
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ValorCota.SnapshotNaoPublicado.selector, FOTO));
        valor.corrigir(FOTO, PRECO, CAMBIO, MOTIVO);

        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ValorCota.SnapshotNaoPublicado.selector, uint64(0)));
        valor.corrigir(0, PRECO, CAMBIO, MOTIVO);

        assertEq(consulta.versaoAtual(FOTO), 0);
    }

    function test_corrigir_preco_zero_reverte() public {
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        vm.prank(admin);
        vm.expectRevert(ValorCota.ValorZero.selector);
        valor.corrigir(FOTO, 0, CAMBIO, MOTIVO);
        assertEq(consulta.versaoAtual(FOTO), 1);
    }

    function test_corrigir_cambio_zero_reverte() public {
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        vm.prank(admin);
        vm.expectRevert(ValorCota.ValorZero.selector);
        valor.corrigir(FOTO, PRECO, 0, MOTIVO);
        assertEq(consulta.versaoAtual(FOTO), 1);
    }

    function test_corrigir_sem_motivo_reverte() public {
        // Correção auditável (seção 3.2): toda correção diz por quê.
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        vm.prank(admin);
        vm.expectRevert(ValorCota.MotivoVazio.selector);
        valor.corrigir(FOTO, PRECO + 1, CAMBIO, "");
        assertEq(consulta.versaoAtual(FOTO), 1);
    }

    function test_corrigir_aceita_motivo_de_um_byte() public {
        // A regra é "motivo não vazio": um caractere já vale. O contrato não julga o texto.
        _publicar(FOTO, DATA, PRECO, CAMBIO);

        vm.expectEmit(address(valor));
        emit ValorCota.ValorCorrigido(FOTO, 2, PRECO + 1, CAMBIO, "x");
        _corrigir(FOTO, PRECO + 1, CAMBIO, "x");

        assertEq(consulta.versaoAtual(FOTO), 2);
        _confere(FOTO, 2, DATA, PRECO + 1, CAMBIO);
        _confere(FOTO, 1, DATA, PRECO, CAMBIO);
    }

    function testFuzz_corrigir_aceita_qualquer_motivo_nao_vazio(string calldata motivo) public {
        vm.assume(bytes(motivo).length > 0);
        _publicar(FOTO, DATA, PRECO, CAMBIO);

        vm.expectEmit(address(valor));
        emit ValorCota.ValorCorrigido(FOTO, 2, PRECO + 1, CAMBIO, motivo);
        _corrigir(FOTO, PRECO + 1, CAMBIO, motivo);

        assertEq(consulta.versaoAtual(FOTO), 2);
    }

    function test_corrigir_sem_mudar_nada_reverte() public {
        // Uma "correção" igual à versão atual só faria o site avisar de uma correção que não existiu.
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ValorCota.CorrecaoSemMudanca.selector, FOTO));
        valor.corrigir(FOTO, PRECO, CAMBIO, MOTIVO);
        assertEq(consulta.versaoAtual(FOTO), 1);
    }

    function test_corrigir_mudando_so_o_preco_ou_so_o_cambio() public {
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        _corrigir(FOTO, PRECO + 1, CAMBIO, MOTIVO);
        _corrigir(FOTO, PRECO + 1, CAMBIO + 1, MOTIVO);
        assertEq(consulta.versaoAtual(FOTO), 3);
    }

    function test_corrigir_de_volta_para_o_valor_da_v1_e_permitido() public {
        // Desfazer uma correção errada é outra correção, com nova versão; nada é apagado.
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        _corrigir(FOTO, 99_000_000, CAMBIO, "FICTICIO: correcao errada");
        _corrigir(FOTO, PRECO, CAMBIO, "FICTICIO: desfaz a v2");
        assertEq(consulta.versaoAtual(FOTO), 3);
        _confere(FOTO, 1, DATA, PRECO, CAMBIO);
        _confere(FOTO, 2, DATA, 99_000_000, CAMBIO);
        _confere(FOTO, 3, DATA, PRECO, CAMBIO);
    }

    function test_corrigir_nao_mexe_em_outro_snapshot() public {
        _publicar(1, DATA, PRECO, CAMBIO);
        _publicar(2, "2026-12-03", PRECO, CAMBIO);
        _corrigir(1, PRECO + 1, CAMBIO, MOTIVO);
        assertEq(consulta.versaoAtual(2), 1);
        _confere(2, 1, "2026-12-03", PRECO, CAMBIO);
    }

    // ------------------------------------------------------------------ valorDe e versaoAtual

    function test_valorDe_versao_zero_devolve_zeros_mesmo_com_snapshot_publicado() public {
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        _confereVazio(FOTO, 0);
    }

    function test_valorDe_versao_futura_devolve_zeros() public {
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        _confereVazio(FOTO, 2);
        _confereVazio(FOTO, type(uint32).max);
    }

    /// valorDe e versaoAtual nunca revertem, com qualquer entrada, inclusive fora do que existe.
    function testFuzz_consultas_nunca_revertem(uint64 id, uint32 versao, bool perto) public {
        if (perto) {
            // Metade das rodadas cai perto do que existe, para exercitar as bordas.
            id = uint64(bound(id, 0, 3));
            versao = uint32(bound(versao, 0, 5));
        }
        _publicar(1, DATA, PRECO, CAMBIO);
        _corrigir(1, PRECO + 1, CAMBIO, MOTIVO);
        _corrigir(1, PRECO + 2, CAMBIO, MOTIVO);
        _publicar(2, "2026-12-03", PRECO, CAMBIO);

        (bool ok, bytes memory ret) = address(valor).staticcall(abi.encodeCall(IValorCotaConsulta.versaoAtual, (id)));
        assertTrue(ok, "versaoAtual reverteu");
        uint32 atual = abi.decode(ret, (uint32));

        (ok, ret) = address(valor).staticcall(abi.encodeCall(IValorCotaConsulta.valorDe, (id, versao)));
        assertTrue(ok, "valorDe reverteu");
        (string memory data, uint256 preco, uint256 cambio) = abi.decode(ret, (string, uint256, uint256));

        if (versao >= 1 && versao <= atual) {
            assertEq(bytes(data).length, 10);
            assertGt(preco, 0);
            assertGt(cambio, 0);
        } else {
            assertEq(bytes(data).length, 0);
            assertEq(preco, 0);
            assertEq(cambio, 0);
        }
    }

    // ------------------------------------------------------------------ motivoDe

    function test_motivoDe_devolve_o_motivo_de_cada_correcao() public {
        _publicar(FOTO, DATA, 10_200_000, 5_000_000);
        _corrigir(FOTO, 10_250_000, 5_000_000, "FICTICIO: preco errado na v1");
        _corrigir(FOTO, 10_250_000, 4_980_000, "FICTICIO: cambio errado na v2");
        _corrigir(FOTO, 10_300_000, 4_980_000, "x");

        _confereMotivo(FOTO, 2, "FICTICIO: preco errado na v1");
        _confereMotivo(FOTO, 3, "FICTICIO: cambio errado na v2");
        _confereMotivo(FOTO, 4, "x");
    }

    function test_motivoDe_vazio_para_a_publicacao_original_e_para_o_que_nao_existe() public {
        // Nada publicado.
        _confereMotivo(FOTO, 0, "");
        _confereMotivo(FOTO, 1, "");
        _confereMotivo(0, 0, "");
        _confereMotivo(0, 1, "");

        // Só a publicação: a versão 1 não é correção e não tem motivo.
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        _confereMotivo(FOTO, 0, "");
        _confereMotivo(FOTO, 1, "");
        _confereMotivo(FOTO, 2, "");

        // Com correções, a versão 1 continua sem motivo, e a versão seguinte à atual também.
        _corrigir(FOTO, PRECO + 1, CAMBIO, MOTIVO);
        _corrigir(FOTO, PRECO + 2, CAMBIO, "FICTICIO: outra correcao");
        _confereMotivo(FOTO, 0, "");
        _confereMotivo(FOTO, 1, "");
        _confereMotivo(FOTO, 4, "");
        _confereMotivo(FOTO, type(uint32).max, "");

        // Outro snapshot, publicado ou não, não herda motivo nenhum.
        _publicar(FOTO + 1, DATA, PRECO, CAMBIO);
        _confereMotivo(FOTO + 1, 1, "");
        _confereMotivo(FOTO + 1, 2, "");
        _confereMotivo(FOTO + 2, 2, "");
        _confereMotivo(type(uint64).max, 2, "");
    }

    function test_motivos_antigos_nunca_mudam() public {
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        for (uint32 i = 1; i <= 12; i++) {
            _corrigir(FOTO, PRECO + i, CAMBIO, string.concat("FICTICIO: correcao numero ", vm.toString(i)));
            // Depois de cada correção, todas as anteriores continuam com o próprio motivo.
            _confereMotivo(FOTO, 1, "");
            for (uint32 j = 1; j <= i; j++) {
                _confereMotivo(FOTO, j + 1, string.concat("FICTICIO: correcao numero ", vm.toString(j)));
            }
            _confereMotivo(FOTO, i + 2, "");
        }
    }

    function test_motivoDe_guarda_motivos_iguais_longos_e_com_acento() public {
        // Mais de 31 bytes (a string ocupa mais de um slot) e com caracteres de vários bytes.
        string memory longo =
            unicode"FICTÍCIO: a gestora republicou o câmbio do dia depois de conferir a fonte; a cotação anterior estava com a vírgula no lugar errado.";
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        _corrigir(FOTO, PRECO + 1, CAMBIO, longo);
        _corrigir(FOTO, PRECO + 2, CAMBIO, "x");
        _corrigir(FOTO, PRECO + 3, CAMBIO, longo); // motivo repetido é permitido
        _corrigir(FOTO, PRECO + 4, CAMBIO, "x");

        _confereMotivo(FOTO, 2, longo);
        _confereMotivo(FOTO, 3, "x");
        _confereMotivo(FOTO, 4, longo);
        _confereMotivo(FOTO, 5, "x");
    }

    function test_correcao_recusada_nao_grava_motivo() public {
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        _corrigir(FOTO, PRECO + 1, CAMBIO, MOTIVO);

        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ValorCota.CorrecaoSemMudanca.selector, FOTO));
        valor.corrigir(FOTO, PRECO + 1, CAMBIO, "FICTICIO: motivo de uma correcao recusada");
        vm.prank(intruso);
        vm.expectRevert();
        valor.corrigir(FOTO, PRECO + 2, CAMBIO, "FICTICIO: motivo de um intruso");

        assertEq(consulta.versaoAtual(FOTO), 2);
        _confereMotivo(FOTO, 2, MOTIVO);
        _confereMotivo(FOTO, 3, "");
    }

    function test_motivoDe_e_o_mesmo_texto_do_evento() public {
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        vm.recordLogs();
        _corrigir(FOTO, PRECO + 1, CAMBIO, MOTIVO);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        (,,, string memory motivoDoEvento) = abi.decode(logs[0].data, (uint32, uint256, uint256, string));
        _confereMotivo(FOTO, 2, motivoDoEvento);
    }

    function testFuzz_motivoDe_devolve_o_motivo_gravado(string calldata primeiro, string calldata segundo) public {
        vm.assume(bytes(primeiro).length > 0 && bytes(segundo).length > 0);
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        _corrigir(FOTO, PRECO + 1, CAMBIO, primeiro);
        _corrigir(FOTO, PRECO + 2, CAMBIO, segundo);

        _confereMotivo(FOTO, 1, "");
        _confereMotivo(FOTO, 2, primeiro);
        _confereMotivo(FOTO, 3, segundo);
        _confereMotivo(FOTO, 4, "");
    }

    /// motivoDe nunca reverte, com qualquer entrada, e só devolve texto para versões criadas por correção.
    function testFuzz_motivoDe_nunca_reverte(uint64 id, uint32 versao, bool perto) public {
        if (perto) {
            id = uint64(bound(id, 0, 3));
            versao = uint32(bound(versao, 0, 5));
        }
        _publicar(1, DATA, PRECO, CAMBIO);
        _corrigir(1, PRECO + 1, CAMBIO, MOTIVO);
        _corrigir(1, PRECO + 2, CAMBIO, "x");
        _publicar(2, "2026-12-03", PRECO, CAMBIO);

        (bool ok, bytes memory ret) =
            address(valor).staticcall(abi.encodeCall(IValorCotaConsulta.motivoDe, (id, versao)));
        assertTrue(ok, "motivoDe reverteu");
        string memory motivo = abi.decode(ret, (string));

        if (id == 1 && versao == 2) assertEq(motivo, MOTIVO);
        else if (id == 1 && versao == 3) assertEq(motivo, "x");
        else assertEq(bytes(motivo).length, 0);
    }

    // ------------------------------------------------------------------ fuzz de valores e de papéis

    function testFuzz_publicar_guarda_qualquer_valor_positivo(uint64 id, uint256 preco, uint256 cambio) public {
        id = uint64(bound(id, 1, type(uint64).max));
        preco = bound(preco, 1, type(uint256).max);
        cambio = bound(cambio, 1, type(uint256).max);
        // Qualquer número de foto, desde que seja o seguinte da fila.
        _pularFilaAte(id - 1);

        vm.expectEmit(address(valor));
        emit ValorCota.ValorPublicado(id, 1, DATA, preco, cambio);
        _publicar(id, DATA, preco, cambio);

        assertEq(consulta.versaoAtual(id), 1);
        assertEq(consulta.ultimoSnapshot(), id);
        _confere(id, 1, DATA, preco, cambio);
    }

    function testFuzz_valor_zero_sempre_recusado(uint256 outro, bool zeraPreco, bool corrigindo) public {
        outro = bound(outro, 1, type(uint256).max);
        uint256 preco = zeraPreco ? 0 : outro;
        uint256 cambio = zeraPreco ? outro : 0;

        if (corrigindo) {
            _publicar(FOTO, DATA, PRECO, CAMBIO);
            vm.prank(admin);
            vm.expectRevert(ValorCota.ValorZero.selector);
            valor.corrigir(FOTO, preco, cambio, MOTIVO);
            assertEq(consulta.versaoAtual(FOTO), 1);
        } else {
            vm.prank(admin);
            vm.expectRevert(ValorCota.ValorZero.selector);
            valor.publicar(FOTO, DATA, preco, cambio);
            assertEq(consulta.versaoAtual(FOTO), 0);
        }
    }

    function testFuzz_historico_preservado_em_varias_correcoes(uint256[6] memory precos, uint256[6] memory cambios)
        public
    {
        uint256[] memory esperadoPreco = new uint256[](6);
        uint256[] memory esperadoCambio = new uint256[](6);
        string[] memory esperadoMotivo = new string[](6); // vazio na posição 0: a publicação não tem motivo
        uint32 n;

        for (uint256 i = 0; i < 6; i++) {
            // Valores pequenos de propósito, para às vezes repetir a versão anterior.
            uint256 p = i % 2 == 0 ? bound(precos[i], 1, 3) : bound(precos[i], 1, type(uint256).max);
            uint256 c = i % 2 == 0 ? bound(cambios[i], 1, 3) : bound(cambios[i], 1, type(uint256).max);

            if (n == 0) {
                vm.expectEmit(address(valor));
                emit ValorCota.ValorPublicado(FOTO, 1, DATA, p, c);
                _publicar(FOTO, DATA, p, c);
            } else if (p == esperadoPreco[n - 1] && c == esperadoCambio[n - 1]) {
                vm.prank(admin);
                vm.expectRevert(abi.encodeWithSelector(ValorCota.CorrecaoSemMudanca.selector, FOTO));
                valor.corrigir(FOTO, p, c, MOTIVO);
                continue;
            } else {
                string memory motivo = string.concat("FICTICIO: passo ", vm.toString(i));
                vm.expectEmit(address(valor));
                emit ValorCota.ValorCorrigido(FOTO, n + 1, p, c, motivo);
                _corrigir(FOTO, p, c, motivo);
                esperadoMotivo[n] = motivo;
            }
            esperadoPreco[n] = p;
            esperadoCambio[n] = c;
            n++;
            assertEq(consulta.versaoAtual(FOTO), n);
        }

        for (uint32 v = 1; v <= n; v++) {
            _confere(FOTO, v, DATA, esperadoPreco[v - 1], esperadoCambio[v - 1]);
            _confereMotivo(FOTO, v, esperadoMotivo[v - 1]);
        }
        _confereVazio(FOTO, 0);
        _confereVazio(FOTO, n + 1);
        _confereMotivo(FOTO, 0, "");
        _confereMotivo(FOTO, n + 1, "");
    }

    function testFuzz_quem_nao_e_admin_nao_publica_nem_corrige(address quem) public {
        vm.assume(quem != admin);
        bytes32 papel = valor.ADMIN();

        vm.prank(quem);
        vm.expectRevert(abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, quem, papel));
        valor.publicar(FOTO, DATA, PRECO, CAMBIO);

        _publicar(FOTO, DATA, PRECO, CAMBIO);
        vm.prank(quem);
        vm.expectRevert(abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, quem, papel));
        valor.corrigir(FOTO, PRECO + 1, CAMBIO, MOTIVO);

        assertEq(consulta.versaoAtual(FOTO), 1);
        _confere(FOTO, 1, DATA, PRECO, CAMBIO);
    }

    // ------------------------------------------------------------------ fuzz da data contra outro calendário

    /// Converte dia civil em número de dias desde 1970-01-01 e volta (algoritmo de Howard Hinnant).
    /// É um calendário independente do contrato: a data existe se e só se a volta devolve a mesma data.
    function _existeNoCalendario(uint256 ano, uint256 mes, uint256 dia) internal pure returns (bool) {
        if (mes < 1 || mes > 12 || dia < 1) return false;
        int256 y = int256(ano) - (mes <= 2 ? int256(1) : int256(0));
        int256 era = (y >= 0 ? y : y - 399) / 400;
        int256 yoe = y - era * 400;
        int256 mp = mes > 2 ? int256(mes) - 3 : int256(mes) + 9;
        int256 doy = (153 * mp + 2) / 5 + int256(dia) - 1;
        int256 doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
        int256 z = era * 146097 + doe; // dias desde 0000-03-01

        era = (z >= 0 ? z : z - 146096) / 146097;
        doe = z - era * 146097;
        yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
        int256 y2 = yoe + era * 400;
        doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        mp = (5 * doy + 2) / 153;
        int256 d2 = doy - (153 * mp + 2) / 5 + 1;
        int256 m2 = mp < 10 ? mp + 3 : mp - 9;
        if (m2 <= 2) y2 += 1;
        return y2 == int256(ano) && m2 == int256(mes) && d2 == int256(dia);
    }

    function _digitos(uint256 n, uint256 casas) internal pure returns (bytes memory b) {
        b = new bytes(casas);
        for (uint256 i = casas; i > 0; i--) {
            b[i - 1] = bytes1(uint8(48 + (n % 10)));
            n /= 10;
        }
    }

    function _formatar(uint256 ano, uint256 mes, uint256 dia) internal pure returns (string memory) {
        return string(abi.encodePacked(_digitos(ano, 4), "-", _digitos(mes, 2), "-", _digitos(dia, 2)));
    }

    function test_calendario_do_teste_confere_casos_conhecidos() public pure {
        assertTrue(_existeNoCalendario(2024, 2, 29));
        assertTrue(_existeNoCalendario(2000, 2, 29));
        assertTrue(_existeNoCalendario(0, 2, 29));
        assertTrue(_existeNoCalendario(2026, 12, 31));
        assertFalse(_existeNoCalendario(2026, 2, 29));
        assertFalse(_existeNoCalendario(1900, 2, 29));
        assertFalse(_existeNoCalendario(2026, 4, 31));
        assertFalse(_existeNoCalendario(2026, 13, 1));
        assertFalse(_existeNoCalendario(2026, 1, 0));
    }

    function testFuzz_data_aceita_se_e_so_se_existe_no_calendario(uint256 ano, uint256 mes, uint256 dia) public {
        ano = bound(ano, 0, 9999);
        mes = bound(mes, 0, 13);
        dia = bound(dia, 0, 32);
        string memory data = _formatar(ano, mes, dia);

        if (_existeNoCalendario(ano, mes, dia)) {
            _deveAceitar(FOTO, data);
        } else {
            _deveRecusar(data);
        }
    }

    /// Lê os bytes como "YYYY-MM-DD" de um jeito independente do contrato e diz se é uma data que existe.
    function _ehDataReal(bytes memory b) internal pure returns (bool) {
        if (b.length != 10 || b[4] != "-" || b[7] != "-") return false;
        uint256[3] memory partes; // ano, mês, dia
        for (uint256 i = 0; i < 10; i++) {
            if (i == 4 || i == 7) continue;
            uint8 c = uint8(b[i]);
            if (c < 48 || c > 57) return false;
            uint256 k = i < 4 ? 0 : (i < 7 ? 1 : 2);
            partes[k] = partes[k] * 10 + (c - 48);
        }
        return _existeNoCalendario(partes[0], partes[1], partes[2]);
    }

    function testFuzz_bytes_quaisquer_so_passam_se_forem_data_real(bytes10 bruto) public {
        bytes memory b = abi.encodePacked(bruto);
        if (_ehDataReal(b)) {
            _deveAceitar(FOTO, string(b));
        } else {
            _deveRecusar(string(b));
        }
    }

    /// Bytes ao acaso quase nunca chegam perto de uma data. Aqui a data é válida e só um byte muda,
    /// então cada posição (inclusive os dois hífens) é exercitada sozinha.
    function testFuzz_data_valida_com_um_byte_trocado(uint256 ano, uint256 mes, uint256 dia, uint8 pos, bytes1 c)
        public
    {
        ano = bound(ano, 0, 9999);
        mes = bound(mes, 1, 12);
        dia = bound(dia, 1, 28);
        bytes memory b = bytes(_formatar(ano, mes, dia));
        b[bound(pos, 0, 9)] = c;

        if (_ehDataReal(b)) {
            _deveAceitar(FOTO, string(b));
        } else {
            _deveRecusar(string(b));
        }
    }

    // ------------------------------------------------------------------ conta de reais para cotas (seção 4.5)

    function test_conta_da_secao_4_5_com_o_valor_publicado() public {
        _publicar(FOTO, "2026-11-30", 10_200_000, 5_000_000);
        (, uint256 preco, uint256 cambio) = consulta.valorDe(FOTO, consulta.versaoAtual(FOTO));

        // Cada cota vale R$ 51,00 (6 casas).
        assertEq(preco * cambio / 1e6, 51_000_000);
        // R$ 60 mil (pedido da seção 6.3): 1.176,470589 cotas.
        assertEq(_minimo(60_000_000_000, preco, cambio), 1_176_470_589);
        // R$ 1 milhão (exemplo da seção 4.5): 19.607,843138 cotas.
        assertEq(_minimo(1_000_000_000_000, preco, cambio), 19_607_843_138);
        // Resultado exato, sem fração: R$ 51,00 é 1 cota.
        assertEq(_minimo(51_000_000, preco, cambio), 1_000_000);
    }

    function test_arredondar_para_cima_nunca_confirma_quem_ficou_abaixo() public {
        _publicar(FOTO, DATA, PRECO, CAMBIO);
        (, uint256 preco, uint256 cambio) = consulta.valorDe(FOTO, 1);
        uint256 minimo = _minimo(60_000_000_000, preco, cambio);
        // Valor em reais (6 casas) de u unidades de cota: u × preço × câmbio ÷ 10^12.
        assertLt((minimo - 1) * preco * cambio / 1e12, 60_000_000_000);
        assertGe(minimo * preco * cambio / 1e12, 60_000_000_000);
    }

    function test_correcao_depois_do_pedido_nao_derruba_o_comprovante_honesto() public {
        _publicar(FOTO, DATA, PRECO, CAMBIO);

        // O verificador faz o pedido e guarda a versão do preço (seção 6.3).
        uint32 versaoValor = consulta.versaoAtual(FOTO);
        (, uint256 p1, uint256 c1) = consulta.valorDe(FOTO, versaoValor);
        uint256 minimoDoPedido = _minimo(60_000_000_000, p1, c1);

        // Depois disso, a gestora corrige o preço.
        _corrigir(FOTO, 10_500_000, CAMBIO, MOTIVO);

        // Recalculando com a versão do pedido, o mínimo é o mesmo: o comprovante honesto continua aceito.
        (, uint256 p, uint256 c) = consulta.valorDe(FOTO, versaoValor);
        assertEq(_minimo(60_000_000_000, p, c), minimoDoPedido);
        // E o verificador sabe que existe versão mais nova, para mostrar o aviso.
        assertGt(consulta.versaoAtual(FOTO), versaoValor);
        (, p, c) = consulta.valorDe(FOTO, consulta.versaoAtual(FOTO));
        assertTrue(_minimo(60_000_000_000, p, c) != minimoDoPedido);
    }

    function test_snapshot_sem_valor_devolve_zeros_para_o_verificador_recusar() public view {
        // Preço ou câmbio ausente para a data: zeros. O verificador recusa e explica (não divide por zero).
        (string memory data, uint256 preco, uint256 cambio) = consulta.valorDe(42, 1);
        assertEq(bytes(data).length, 0);
        assertEq(preco * cambio, 0);
        assertEq(consulta.versaoAtual(42), 0);
    }
}
