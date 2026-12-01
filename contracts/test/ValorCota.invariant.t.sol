// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, Vm} from "forge-std/Test.sol";
import {ValorCota} from "../src/ValorCota.sol";

/// Faz publicações e correções aleatórias, às vezes válidas e às vezes não, em poucos snapshots.
/// Guarda o histórico que a regra manda ter e anota toda "surpresa": o contrato aceitou o que devia recusar,
/// recusou o que devia aceitar, ou subiu a versão em outro passo que não 1.
/// Em paralelo, monta um segundo histórico só com os eventos emitidos, como o indexador faz, sem olhar o que
/// foi pedido ao contrato.
contract Gestora is Test {
    ValorCota internal valor;
    address internal admin;
    address internal intruso;

    /// Snapshots 0 a 3. O 0 é sempre recusado.
    uint64 public constant N_FOTOS = 4;

    /// `motivo` fica vazio na publicação (versão 1) e guarda o motivo pedido em cada correção.
    struct Par {
        uint256 preco;
        uint256 cambio;
        string motivo;
    }

    mapping(uint64 snapshotId => Par[]) internal esperado;
    mapping(uint64 snapshotId => string) public dataEsperada;

    uint256 public surpresas;
    string public ultimaSurpresa;

    // ---- histórico montado só com os eventos (ValorPublicado e ValorCorrigido)

    /// O que os eventos disseram de uma versão. `eventos` conta quantos eventos citaram essa versão.
    struct Linha {
        uint256 eventos;
        bool publicacao;
        uint256 preco;
        uint256 cambio;
        string motivo;
    }

    mapping(uint64 snapshotId => mapping(uint32 versao => Linha)) public linhaPorEvento;
    mapping(uint64 snapshotId => uint256) public eventosDoSnapshot;
    mapping(uint64 snapshotId => uint256) public publicacoesPorEvento;
    mapping(uint64 snapshotId => uint32) public maiorVersaoPorEvento;
    mapping(uint64 snapshotId => string) public dataPorEvento;
    /// Log de outro contrato, com outro formato, de outro snapshot que não o da chamada, numa chamada recusada,
    /// ou mais de um log numa chamada aceita.
    uint256 public logsInesperados;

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
    function motivoEsperado(uint64 id, uint256 i) external view returns (string memory) {
        return esperado[id][i].motivo;
    }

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

    /// Vazio (sempre recusado), um byte só, ou um texto que muda de uma correção para outra.
    function _motivo(uint256 x) internal pure returns (string memory) {
        uint256 k = x % 5;
        if (k == 0) return "";
        if (k == 1) return "x";
        return string.concat("FICTICIO: correcao ", vm.toString((x >> 8) % 1000));
    }

    /// Lê os logs de uma chamada como o indexador: só o endereço do contrato, os tópicos e os dados.
    function _reproduzir(Vm.Log[] memory logs, uint64 idDaChamada, bool aceitou) internal {
        if (logs.length != (aceitou ? 1 : 0)) logsInesperados++;
        for (uint256 i = 0; i < logs.length; i++) {
            Vm.Log memory log = logs[i];
            if (log.emitter != address(valor) || log.topics.length != 2) {
                logsInesperados++;
                continue;
            }
            uint64 id = uint64(uint256(log.topics[1]));
            if (id != idDaChamada) logsInesperados++;

            uint32 versao;
            Linha memory linha;
            if (log.topics[0] == ValorCota.ValorPublicado.selector) {
                string memory data;
                (versao, data, linha.preco, linha.cambio) = abi.decode(log.data, (uint32, string, uint256, uint256));
                linha.publicacao = true;
                publicacoesPorEvento[id]++;
                dataPorEvento[id] = data;
            } else if (log.topics[0] == ValorCota.ValorCorrigido.selector) {
                (versao, linha.preco, linha.cambio, linha.motivo) =
                    abi.decode(log.data, (uint32, uint256, uint256, string));
            } else {
                logsInesperados++;
                continue;
            }
            linha.eventos = linhaPorEvento[id][versao].eventos + 1;
            linhaPorEvento[id][versao] = linha;
            eventosDoSnapshot[id]++;
            if (versao > maiorVersaoPorEvento[id]) maiorVersaoPorEvento[id] = versao;
        }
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

        bool aceitou;
        vm.recordLogs();
        vm.prank(quem);
        try valor.publicar(id, data, preco, cambio) {
            aceitou = true;
        } catch {}
        _reproduzir(vm.getRecordedLogs(), id, aceitou);

        if (!aceitou) {
            if (deveAceitar) _surpresa("publicar recusou o que devia aceitar");
            return;
        }
        if (!deveAceitar) return _surpresa("publicar aceitou o que devia recusar");
        if (valor.versaoAtual(id) != antes + 1) return _surpresa("publicar nao subiu a versao em 1");
        esperado[id].push(Par(preco, cambio, ""));
        dataEsperada[id] = data;
    }

    function corrigir(uint256 semente, uint256 p, uint256 c) external {
        uint64 id = uint64(semente % N_FOTOS);
        address quem = (semente >> 64) % 8 == 0 ? intruso : admin;
        string memory motivo = _motivo(semente >> 128);
        uint256 preco = _quantia(p);
        uint256 cambio = _quantia(c);

        uint256 n = esperado[id].length;
        bool mudou = n == 0 || esperado[id][n - 1].preco != preco || esperado[id][n - 1].cambio != cambio;
        bool deveAceitar = quem == admin && n > 0 && preco != 0 && cambio != 0 && bytes(motivo).length > 0 && mudou;
        uint32 antes = valor.versaoAtual(id);

        bool aceitou;
        vm.recordLogs();
        vm.prank(quem);
        try valor.corrigir(id, preco, cambio, motivo) {
            aceitou = true;
        } catch {}
        _reproduzir(vm.getRecordedLogs(), id, aceitou);

        if (!aceitou) {
            if (deveAceitar) _surpresa("corrigir recusou o que devia aceitar");
            return;
        }
        if (!deveAceitar) return _surpresa("corrigir aceitou o que devia recusar");
        if (valor.versaoAtual(id) != antes + 1) return _surpresa("corrigir nao subiu a versao em 1");
        esperado[id].push(Par(preco, cambio, motivo));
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

    /// Nenhuma versão antiga muda depois de gravada (valor e motivo), e a data é a da publicação original.
    /// A versão 0 e a seguinte à atual devolvem zeros e motivo vazio.
    function invariant_versoes_antigas_nunca_mudam() public view {
        for (uint64 id = 0; id < gestora.N_FOTOS(); id++) {
            uint256 n = gestora.versoesEsperadas(id);
            for (uint256 i = 0; i < n; i++) {
                (string memory data, uint256 preco, uint256 cambio) = valor.valorDe(id, uint32(i + 1));
                (uint256 precoEsperado, uint256 cambioEsperado) = gestora.valorEsperado(id, i);
                assertEq(data, gestora.dataEsperada(id));
                assertEq(preco, precoEsperado);
                assertEq(cambio, cambioEsperado);
                assertEq(valor.motivoDe(id, uint32(i + 1)), gestora.motivoEsperado(id, i), "motivo mudou");
            }
            _vazio(id, 0);
            _vazio(id, uint32(n + 1));
        }
    }

    /// O histórico montado só com os eventos é igual ao que as consultas devolvem: cada versão de 1 até a atual
    /// tem exatamente um evento (a 1 é a publicação, as outras são correções), com a mesma versão, data, preço
    /// e câmbio de `valorDe`, e o motivo de cada `ValorCorrigido` é o de `motivoDe` (vazio na versão 1).
    /// É o que garante que o indexador (eventos) e o verificador (consulta) veem o mesmo.
    function invariant_eventos_reconstroem_o_valorDe() public view {
        assertEq(gestora.logsInesperados(), 0, "log inesperado");
        for (uint64 id = 0; id < gestora.N_FOTOS(); id++) {
            uint32 n = valor.versaoAtual(id);
            assertEq(gestora.eventosDoSnapshot(id), n, "eventos do snapshot != versao atual");
            assertEq(gestora.maiorVersaoPorEvento(id), n, "maior versao nos eventos != versao atual");
            assertEq(gestora.publicacoesPorEvento(id), n == 0 ? 0 : 1, "publicacoes do snapshot");
            string memory dataPorEvento = gestora.dataPorEvento(id);
            for (uint32 v = 1; v <= n; v++) {
                _confereLinha(id, v, dataPorEvento);
            }
        }
    }

    function _confereLinha(uint64 id, uint32 v, string memory dataPorEvento) internal view {
        (uint256 eventos, bool publicacao, uint256 precoPorEvento, uint256 cambioPorEvento, string memory motivo) =
            gestora.linhaPorEvento(id, v);
        assertEq(eventos, 1, "versao sem evento ou com mais de um");
        assertEq(publicacao, v == 1, "so a versao 1 vem de ValorPublicado");
        (string memory data, uint256 preco, uint256 cambio) = valor.valorDe(id, v);
        assertEq(data, dataPorEvento, "dataISO do evento != valorDe");
        assertEq(preco, precoPorEvento, "preco do evento != valorDe");
        assertEq(cambio, cambioPorEvento, "cambio do evento != valorDe");
        // ValorPublicado não tem motivo: a linha da versão 1 fica com o texto vazio.
        assertEq(valor.motivoDe(id, v), motivo, "motivo do evento != motivoDe");
        if (v > 1) assertGt(bytes(motivo).length, 0, "correcao sem motivo no evento");
    }

    function _vazio(uint64 id, uint32 versao) internal view {
        (string memory data, uint256 preco, uint256 cambio) = valor.valorDe(id, versao);
        assertEq(bytes(data).length, 0);
        assertEq(preco, 0);
        assertEq(cambio, 0);
        assertEq(bytes(valor.motivoDe(id, versao)).length, 0);
    }
}
