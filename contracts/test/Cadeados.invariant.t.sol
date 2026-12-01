// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Cadeados} from "../src/Cadeados.sol";

/// Faz chamadas aleatórias (registrar, trocar, publicar raiz, avançar bloco) entre poucas carteiras,
/// uma delas a do ADMIN.
///
/// O operador guarda a sua própria memória do que aconteceu (os "fantasmas") e, antes de cada chamada,
/// decide pela regra da especificação se ela deveria ser aceita ou recusada. Depois compara com o que o
/// contrato fez. Assim, se uma regra sumir do contrato, a divergência aparece mesmo que o estado do
/// contrato continue "coerente consigo mesmo".
contract OperadorCadeados is Test {
    uint256 internal constant MODULO = 21888242871839275222246405745257275088548364400416034343698204186575808495617;

    Cadeados internal cadeados;
    address internal admin;
    address[] public carteiras;

    // Fantasmas dos cadeados
    mapping(address carteira => bytes32) public atual;
    mapping(bytes32 impressao => bool) public jaAceita;
    bytes32[] public aceitas;

    // Fantasmas das raízes
    uint64 public ultimo;
    mapping(uint64 snapshotId => bytes32) public raizVista;
    mapping(uint64 snapshotId => uint64) public blocoVisto;
    mapping(uint64 snapshotId => uint32) public nFolhasVisto;

    // Violações: o contrato aceitou o que a regra manda recusar, ou recusou o que ela manda aceitar.
    bool public aceitouImpressaoInvalida;
    bool public aceitouImpressaoUsada;
    bool public aceitouSegundoCadeado;
    bool public aceitouTrocaSemCadeado;
    bool public aceitouPublicacaoIndevida;
    bool public recusouOQueDeviaAceitar;

    // Contadores, só para conferir que o operador realmente exercitou o contrato.
    uint256 public registros;
    uint256 public trocas;
    uint256 public publicacoes;
    uint256 public recusas;
    uint256 public chamadas;

    constructor(Cadeados _cadeados, address _admin) {
        cadeados = _cadeados;
        admin = _admin;
        carteiras.push(makeAddr("c0"));
        carteiras.push(makeAddr("c1"));
        carteiras.push(makeAddr("c2"));
        carteiras.push(makeAddr("c3"));
        carteiras.push(makeAddr("c4"));
        // Quem tem o papel ADMIN é uma carteira comum para os cadeados: entra na lista como as outras.
        carteiras.push(_admin);
    }

    function quantasCarteiras() external view returns (uint256) {
        return carteiras.length;
    }

    function quantasAceitas() external view returns (uint256) {
        return aceitas.length;
    }

    /// Mistura bordas do campo, poucos valores pequenos (colisão frequente, inclui o zero) e valores
    /// quaisquer de 256 bits (a maioria fora do campo).
    function _escolher(uint256 semente) internal pure returns (bytes32) {
        uint256 modo = semente % 3;
        uint256 resto = semente / 3;
        if (modo == 0) {
            uint256[7] memory bordas = [uint256(0), 1, 2, MODULO - 1, MODULO, MODULO + 1, type(uint256).max];
            return bytes32(bordas[resto % bordas.length]);
        }
        if (modo == 1) return bytes32(resto % 24);
        return bytes32(semente);
    }

    function _valida(bytes32 impressao) internal pure returns (bool) {
        return impressao != bytes32(0) && uint256(impressao) < MODULO;
    }

    function _aceitar(bytes32 impressao) internal {
        jaAceita[impressao] = true;
        aceitas.push(impressao);
    }

    function registrar(uint256 quem, uint256 semente) external {
        chamadas++;
        address carteira = carteiras[quem % carteiras.length];
        bytes32 impressao = _escolher(semente);
        bool valida = _valida(impressao);
        bool usada = jaAceita[impressao];
        bool tinha = atual[carteira] != bytes32(0);

        vm.prank(carteira);
        try cadeados.registrar(impressao) {
            if (!valida) aceitouImpressaoInvalida = true;
            if (usada) aceitouImpressaoUsada = true;
            if (tinha) aceitouSegundoCadeado = true;
            _aceitar(impressao);
            atual[carteira] = impressao;
            registros++;
        } catch {
            if (valida && !usada && !tinha) recusouOQueDeviaAceitar = true;
            recusas++;
        }
    }

    function trocarCadeado(uint256 quem, uint256 semente) external {
        chamadas++;
        address carteira = carteiras[quem % carteiras.length];
        bytes32 nova = _escolher(semente);
        bool valida = _valida(nova);
        bool usada = jaAceita[nova];
        bool tinha = atual[carteira] != bytes32(0);

        vm.prank(carteira);
        try cadeados.trocarCadeado(nova) {
            if (!valida) aceitouImpressaoInvalida = true;
            if (usada) aceitouImpressaoUsada = true;
            if (!tinha) aceitouTrocaSemCadeado = true;
            _aceitar(nova);
            atual[carteira] = nova;
            trocas++;
        } catch {
            if (valida && !usada && tinha) recusouOQueDeviaAceitar = true;
            recusas++;
        }
    }

    /// O bloco da foto. De cada oito vezes: uma o bloco atual e uma o seguinte (recusados, ainda não passaram);
    /// uma o mesmo bloco da última foto (aceito); uma o bloco logo antes do da última foto (recusado, volta
    /// atrás); duas um bloco do da última foto em diante; e duas um bloco passado qualquer, antes ou depois.
    function _escolherBloco(uint256 semente) internal view returns (uint64) {
        uint256 modo = semente % 8;
        uint256 resto = semente / 8;
        uint256 daUltima = blocoVisto[ultimo]; // zero enquanto não há foto
        if (modo == 0) return uint64(block.number);
        if (modo == 1) return uint64(block.number + 1);
        if (modo == 2) return uint64(daUltima);
        if (modo == 3) return uint64(daUltima > 0 ? daUltima - 1 : 0);
        if (modo <= 5 && daUltima < block.number) return uint64(daUltima + resto % (block.number - daUltima));
        return uint64(resto % block.number);
    }

    function publicarRaiz(uint256 quem, uint256 sementeId, uint256 sementeRaiz, uint256 sementeBloco, uint32 nFolhas)
        external
    {
        chamadas++;
        // Dois terços das vezes quem chama é o ADMIN; no resto, uma carteira da lista (que também o inclui).
        address chamador = quem % 3 != 0 ? admin : carteiras[quem % carteiras.length];
        bool ehAdmin = chamador == admin;

        // Na maior parte das vezes tenta a próxima foto; às vezes repete, pula ou usa zero.
        uint64 id;
        uint256 modoId = sementeId % 3;
        if (modoId == 0) id = ultimo + 1;
        else if (modoId == 1) id = uint64((sementeId / 3) % (uint256(ultimo) + 3));
        else id = uint64(sementeId / 3);

        bytes32 raiz = sementeRaiz % 5 == 0 ? _escolher(sementeRaiz / 5) : bytes32(sementeRaiz % MODULO);
        uint64 bloco = _escolherBloco(sementeBloco);
        nFolhas = uint32(bound(nFolhas, 0, 260));

        // O bloco da foto não volta atrás: a partir da foto 2, é maior ou igual ao da foto anterior.
        bool blocoNaoVolta = ultimo == 0 || bloco >= blocoVisto[ultimo];
        bool deveAceitar = ehAdmin && id == ultimo + 1 && _valida(raiz) && nFolhas >= 1 && nFolhas <= 256
            && bloco < block.number && blocoNaoVolta;

        vm.prank(chamador);
        try cadeados.publicarRaiz(id, raiz, bloco, nFolhas) {
            if (!deveAceitar) aceitouPublicacaoIndevida = true;
            if (raizVista[id] == bytes32(0)) {
                raizVista[id] = raiz;
                blocoVisto[id] = bloco;
                nFolhasVisto[id] = nFolhas;
            }
            if (id > ultimo) ultimo = id;
            publicacoes++;
        } catch {
            if (deveAceitar) recusouOQueDeviaAceitar = true;
            recusas++;
        }
    }

    function avancarBloco(uint8 n) external {
        chamadas++;
        vm.roll(block.number + 1 + n);
    }
}

contract CadeadosInvariantTest is Test {
    Cadeados internal cadeados;
    OperadorCadeados internal operador;

    function setUp() public {
        vm.roll(100);
        address admin = makeAddr("admin");
        cadeados = new Cadeados(admin);
        operador = new OperadorCadeados(cadeados, admin);

        targetContract(address(operador));
        bytes4[] memory acoes = new bytes4[](4);
        acoes[0] = OperadorCadeados.registrar.selector;
        acoes[1] = OperadorCadeados.trocarCadeado.selector;
        acoes[2] = OperadorCadeados.publicarRaiz.selector;
        acoes[3] = OperadorCadeados.avancarBloco.selector;
        targetSelector(FuzzSelector({addr: address(operador), selectors: acoes}));
    }

    /// Ao fim de cada sequência longa, o operador realmente registrou, trocou, publicou e teve chamadas
    /// recusadas. Sem isso, as invariantes poderiam passar "de graça", com o contrato nunca aceitando nada.
    /// Sequências curtas (a repetição de uma falha já encontrada, por exemplo) ficam de fora.
    function afterInvariant() public view {
        if (operador.chamadas() < 100) return;
        assertGt(operador.registros(), 0, "nenhum registro aceito");
        assertGt(operador.trocas(), 0, "nenhuma troca aceita");
        assertGt(operador.publicacoes(), 0, "nenhuma raiz publicada");
        assertGt(operador.recusas(), 0, "nenhuma chamada recusada");
    }

    /// Nenhuma chamada foi aceita contra a regra, e nenhuma chamada válida foi recusada.
    function invariant_contrato_segue_a_especificacao() public view {
        assertFalse(operador.aceitouImpressaoInvalida(), "aceitou impressao zero ou fora do campo");
        assertFalse(operador.aceitouImpressaoUsada(), "aceitou impressao ja usada");
        assertFalse(operador.aceitouSegundoCadeado(), "aceitou segundo cadeado na mesma carteira");
        assertFalse(operador.aceitouTrocaSemCadeado(), "aceitou troca sem cadeado");
        assertFalse(operador.aceitouPublicacaoIndevida(), "aceitou publicacao indevida");
        assertFalse(operador.recusouOQueDeviaAceitar(), "recusou chamada valida");
    }

    /// Duas carteiras nunca dividem a mesma impressão.
    function invariant_duas_carteiras_nunca_dividem_impressao() public view {
        uint256 n = operador.quantasCarteiras();
        for (uint256 i = 0; i < n; i++) {
            bytes32 ii = cadeados.impressaoDe(operador.carteiras(i));
            if (ii == bytes32(0)) continue;
            for (uint256 j = i + 1; j < n; j++) {
                assertTrue(ii != cadeados.impressaoDe(operador.carteiras(j)), "impressao compartilhada");
            }
        }
    }

    /// A impressão atual de cada carteira é a que o operador viu por último, e é um elemento válido do campo.
    function invariant_impressao_atual_bate_e_e_valida() public view {
        uint256 n = operador.quantasCarteiras();
        for (uint256 i = 0; i < n; i++) {
            address c = operador.carteiras(i);
            bytes32 imp = cadeados.impressaoDe(c);
            assertEq(imp, operador.atual(c));
            if (imp != bytes32(0)) {
                assertLt(uint256(imp), cadeados.MODULO_BN254());
            }
        }
    }

    /// Toda impressão que já foi aceita continua marcada como usada, inclusive as que foram trocadas.
    function invariant_impressao_usada_fica_usada_para_sempre() public view {
        uint256 n = operador.quantasAceitas();
        for (uint256 i = 0; i < n; i++) {
            assertTrue(cadeados.impressaoUsada(operador.aceitas(i)), "impressao usada foi liberada");
        }
    }

    /// As fotos são 1, 2, ..., ultimoSnapshot, sem lacuna; nenhuma raiz publicada muda; depois da última, zeros.
    function invariant_fotos_em_ordem_e_imutaveis() public view {
        uint64 ultimo = cadeados.ultimoSnapshot();
        assertEq(ultimo, operador.ultimo());
        for (uint64 id = 1; id <= ultimo; id++) {
            (bytes32 raiz, uint64 bloco, uint32 nFolhas) = cadeados.raizDe(id);
            assertTrue(raiz != bytes32(0), "lacuna nas fotos");
            assertEq(raiz, operador.raizVista(id));
            assertEq(bloco, operador.blocoVisto(id));
            assertEq(nFolhas, operador.nFolhasVisto(id));
        }
        (bytes32 depois,,) = cadeados.raizDe(ultimo + 1);
        assertEq(depois, bytes32(0));
        (bytes32 zero,,) = cadeados.raizDe(0);
        assertEq(zero, bytes32(0));
    }

    /// O bloco de cada foto é maior ou igual ao da foto anterior (duas fotos no mesmo bloco são permitidas) e
    /// já passou. Lido só do contrato, sem depender da memória do operador.
    function invariant_blocos_das_fotos_nunca_voltam_atras() public view {
        uint64 ultimo = cadeados.ultimoSnapshot();
        uint64 anterior = 0;
        for (uint64 id = 1; id <= ultimo; id++) {
            (, uint64 bloco,) = cadeados.raizDe(id);
            assertGe(bloco, anterior, "o bloco da foto voltou atras");
            assertLt(bloco, block.number, "o bloco da foto ainda nao passou");
            anterior = bloco;
        }
    }
}
