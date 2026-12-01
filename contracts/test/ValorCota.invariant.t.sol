// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ValorCota} from "../src/ValorCota.sol";

/// Faz publicações e correções aleatórias, às vezes válidas e às vezes não, em poucos snapshots.
/// Guarda o histórico que a regra manda ter e anota toda "surpresa": o contrato aceitou o que devia recusar,
/// recusou o que devia aceitar, ou subiu a versão em outro passo que não 1.
contract Gestora is Test {
    ValorCota internal valor;
    address internal admin;
    address internal intruso;

    /// Snapshots 0 a 3. O 0 é sempre recusado.
    uint64 public constant N_FOTOS = 4;

    struct Par {
        uint256 preco;
        uint256 cambio;
    }

    mapping(uint64 snapshotId => Par[]) internal esperado;
    mapping(uint64 snapshotId => string) public dataEsperada;

    uint256 public surpresas;
    string public ultimaSurpresa;

    constructor(ValorCota _valor, address _admin) {
        valor = _valor;
        admin = _admin;
        intruso = makeAddr("intruso");
    }

    function versoesEsperadas(uint64 id) external view returns (uint256) {
        return esperado[id].length;
    }

    function valorEsperado(uint64 id, uint256 i) external view returns (uint256 preco, uint256 cambio) {
        Par storage par = esperado[id][i];
        return (par.preco, par.cambio);
    }

    /// Zero, o maior uint256 ou um valor de 1 a 3 (repetições frequentes, para exercitar a correção sem mudança).
    function _quantia(uint256 x) internal pure returns (uint256) {
        uint256 k = x % 8;
        if (k == 0) return 0;
        if (k == 1) return type(uint256).max;
        return 1 + (x >> 8) % 3;
    }

    function _data(uint256 x) internal pure returns (string memory data, bool valida) {
        uint256 k = x % 7;
        if (k == 0) return ("2026-12-01", true);
        if (k == 1) return ("2026-12-02", true);
        if (k == 2) return ("2024-02-29", true);
        if (k == 3) return ("2026-02-29", false);
        if (k == 4) return ("2026-12-2", false);
        if (k == 5) return ("", false);
        return ("2026-13-01", false);
    }

    function _surpresa(string memory o_que) internal {
        surpresas++;
        ultimaSurpresa = o_que;
    }

    function publicar(uint256 semente, uint256 p, uint256 c, uint256 d) external {
        uint64 id = uint64(semente % N_FOTOS);
        address quem = (semente >> 64) % 8 == 0 ? intruso : admin;
        uint256 preco = _quantia(p);
        uint256 cambio = _quantia(c);
        (string memory data, bool dataValida) = _data(d);

        bool deveAceitar =
            quem == admin && id != 0 && esperado[id].length == 0 && preco != 0 && cambio != 0 && dataValida;
        uint32 antes = valor.versaoAtual(id);

        vm.prank(quem);
        try valor.publicar(id, data, preco, cambio) {
            if (!deveAceitar) return _surpresa("publicar aceitou o que devia recusar");
            if (valor.versaoAtual(id) != antes + 1) return _surpresa("publicar nao subiu a versao em 1");
            esperado[id].push(Par(preco, cambio));
            dataEsperada[id] = data;
        } catch {
            if (deveAceitar) _surpresa("publicar recusou o que devia aceitar");
        }
    }

    function corrigir(uint256 semente, uint256 p, uint256 c) external {
        uint64 id = uint64(semente % N_FOTOS);
        address quem = (semente >> 64) % 8 == 0 ? intruso : admin;
        string memory motivo = (semente >> 128) % 5 == 0 ? "" : "FICTICIO: correcao";
        uint256 preco = _quantia(p);
        uint256 cambio = _quantia(c);

        uint256 n = esperado[id].length;
        bool mudou = n == 0 || esperado[id][n - 1].preco != preco || esperado[id][n - 1].cambio != cambio;
        bool deveAceitar = quem == admin && n > 0 && preco != 0 && cambio != 0 && bytes(motivo).length > 0 && mudou;
        uint32 antes = valor.versaoAtual(id);

        vm.prank(quem);
        try valor.corrigir(id, preco, cambio, motivo) {
            if (!deveAceitar) return _surpresa("corrigir aceitou o que devia recusar");
            if (valor.versaoAtual(id) != antes + 1) return _surpresa("corrigir nao subiu a versao em 1");
            esperado[id].push(Par(preco, cambio));
        } catch {
            if (deveAceitar) _surpresa("corrigir recusou o que devia aceitar");
        }
    }
}

contract ValorCotaInvariantTest is Test {
    ValorCota internal valor;
    Gestora internal gestora;

    function setUp() public {
        address admin = makeAddr("admin");
        valor = new ValorCota(admin);
        gestora = new Gestora(valor, admin);

        bytes4[] memory acoes = new bytes4[](2);
        acoes[0] = Gestora.publicar.selector;
        acoes[1] = Gestora.corrigir.selector;
        targetContract(address(gestora));
        targetSelector(FuzzSelector({addr: address(gestora), selectors: acoes}));
    }

    /// O contrato aceita exatamente o que a regra manda, e cada chamada aceita sobe a versão em 1.
    function invariant_so_aceita_o_que_a_regra_manda() public view {
        assertEq(gestora.surpresas(), 0, gestora.ultimaSurpresa());
    }

    /// A versão atual é o número de publicações e correções aceitas: só cresce, de 1 em 1.
    function invariant_versao_atual_igual_ao_historico() public view {
        for (uint64 id = 0; id < gestora.N_FOTOS(); id++) {
            assertEq(valor.versaoAtual(id), gestora.versoesEsperadas(id));
        }
    }

    /// Nenhuma versão antiga muda depois de gravada, e a data é a da publicação original.
    /// A versão 0 e a seguinte à atual devolvem zeros.
    function invariant_versoes_antigas_nunca_mudam() public view {
        for (uint64 id = 0; id < gestora.N_FOTOS(); id++) {
            uint256 n = gestora.versoesEsperadas(id);
            for (uint256 i = 0; i < n; i++) {
                (string memory data, uint256 preco, uint256 cambio) = valor.valorDe(id, uint32(i + 1));
                (uint256 precoEsperado, uint256 cambioEsperado) = gestora.valorEsperado(id, i);
                assertEq(data, gestora.dataEsperada(id));
                assertEq(preco, precoEsperado);
                assertEq(cambio, cambioEsperado);
            }
            _vazio(id, 0);
            _vazio(id, uint32(n + 1));
        }
    }

    function _vazio(uint64 id, uint32 versao) internal view {
        (string memory data, uint256 preco, uint256 cambio) = valor.valorDe(id, versao);
        assertEq(bytes(data).length, 0);
        assertEq(preco, 0);
        assertEq(cambio, 0);
    }
}
