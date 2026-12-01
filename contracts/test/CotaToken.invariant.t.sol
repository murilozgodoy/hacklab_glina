// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, Vm} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {CotaToken} from "../src/CotaToken.sol";

/// Faz operações aleatórias no CotaToken e mantém um "livro" reconstruído SÓ pelos logs, como o indexador faz.
///
/// Cobre todas as entradas que movem cotas (emitir, transfer, transferFrom, resgatar), mais approve, bloquear e
/// desbloquear, com qualquer ator chamando: quem tem papel, quem não tem, quem está bloqueado e um estranho sem
/// cotas. Os valores incluem zero e uma unidade acima do saldo.
///
/// Nenhuma recusa é escondida. Antes de cada chamada o operador prevê, pelo livro, a resposta exata do contrato
/// (sucesso ou o erro com seus argumentos). Recusa prevista é contada em `recusas`; qualquer outra resposta soma
/// em `respostasInesperadas` e quebra o invariante. O operador nunca reverte: o `fail_on_revert` do foundry.toml
/// garante que um defeito do próprio operador também apareça.
contract Operador is Test {
    CotaToken public immutable cota;
    address internal immutable emissor;
    address internal immutable compliance;
    address[] public atores;

    // ---- livro reconstruído só pelos logs
    mapping(address carteira => uint256) public saldoPorEventos;
    uint256 public totalPorEventos;
    mapping(address carteira => bool) public bloqueadaPorEventos;
    mapping(address carteira => uint256) public saldoNoBloqueio;

    // ---- defeitos encontrados (todos precisam ficar em zero)
    uint256 public respostasInesperadas;
    bytes public primeiraRespostaInesperada;
    bytes public respostaQueEraEsperada;
    uint256 public logsInesperados; // evento desconhecido, de outro contrato ou em quantidade errada
    uint256 public pareamentosQuebrados; // Emissao ou Resgate sem o Transfer colado logo antes
    uint256 public transfersDeZero;
    uint256 public saldosNegativosPorEventos; // Transfer tirando mais do que o livro tinha
    uint256 public bloqueiosForaDeOrdem; // Bloqueio de quem já estava bloqueada, ou Desbloqueio de quem não estava
    uint256 public saldosBloqueadosAlterados;

    // ---- contadores (mostram que o operador de fato exercita cada caminho)
    uint256 public sucessos;
    mapping(bytes4 seletor => uint256) public recusas;

    constructor(CotaToken _cota, address _admin, address _emissor, address _compliance) {
        cota = _cota;
        emissor = _emissor;
        compliance = _compliance;
        atores.push(makeAddr("c0"));
        atores.push(makeAddr("c1"));
        atores.push(makeAddr("c2"));
        atores.push(_emissor);
        atores.push(_compliance);
        atores.push(_admin);
        atores.push(makeAddr("estranho"));
    }

    function quantosAtores() external view returns (uint256) {
        return atores.length;
    }

    // ------------------------------------------------------------------ operações

    /// `intruso` troca o emissor por um ator qualquer, que quase sempre não tem o papel.
    function emitir(uint256 i, uint256 qtd, bool semRef, bool intruso, uint256 k) external {
        address quem = intruso ? _ator(k) : emissor;
        address para = _ator(i);
        qtd = bound(qtd, 0, 1e15);
        bytes memory esperado = cota.hasRole(cota.EMISSOR(), quem)
            ? _erroDoMovimento(address(0), para, qtd)
            : _semPapel(quem, cota.EMISSOR());
        _chamar(quem, abi.encodeCall(cota.emitir, (para, qtd, semRef ? bytes32(0) : bytes32(qtd))), esperado, 2);
    }

    function transferir(uint256 i, uint256 j, uint256 qtd) external {
        address de = _ator(i);
        address para = _ator(j);
        qtd = bound(qtd, 0, saldoPorEventos[de] + 1);
        _chamar(de, abi.encodeCall(cota.transfer, (para, qtd)), _erroDoMovimento(de, para, qtd), 1);
    }

    function aprovar(uint256 i, uint256 j, uint256 qtd, bool semLimite) external {
        if (semLimite) qtd = type(uint256).max;
        // approve não move cotas: é aceito sempre, inclusive de e para carteira bloqueada.
        _chamar(_ator(i), abi.encodeCall(cota.approve, (_ator(j), qtd)), "", 1);
    }

    /// `s` é quem chama: pode ser o dono, alguém com permissão, alguém sem permissão ou alguém bloqueado.
    function transferirDe(uint256 s, uint256 i, uint256 j, uint256 qtd) external {
        address de = _ator(i);
        qtd = bound(qtd, 0, saldoPorEventos[de] + 1);
        _transferFrom(_ator(s), de, _ator(j), qtd);
    }

    function resgatar(uint256 i, uint256 qtd) external {
        address de = _ator(i);
        qtd = bound(qtd, 0, saldoPorEventos[de] + 1);
        _chamar(de, abi.encodeCall(cota.resgatar, (qtd)), _erroDoMovimento(de, address(0), qtd), 2);
    }

    /// O ataque que a recusa de valor zero fecha: qualquer ator tenta gravar um Transfer de 0 no histórico de
    /// outra carteira, por `transferFrom` (sem precisar de permissão) ou por `transfer` (sem precisar de saldo).
    function forjarMovimentoDeZero(uint256 s, uint256 i, uint256 j, bool comTransferFrom) external {
        address quem = _ator(s);
        address para = _ator(j);
        if (comTransferFrom) {
            _transferFrom(quem, _ator(i), para, 0);
        } else {
            _chamar(quem, abi.encodeCall(cota.transfer, (para, 0)), _erroDoMovimento(quem, para, 0), 1);
        }
    }

    function bloquear(uint256 i, bool motivoVazio, bool intruso, uint256 k) external {
        address quem = intruso ? _ator(k) : compliance;
        address carteira = _ator(i);
        bytes memory esperado;
        if (!cota.hasRole(cota.COMPLIANCE(), quem)) {
            esperado = _semPapel(quem, cota.COMPLIANCE());
        } else if (bloqueadaPorEventos[carteira]) {
            esperado = abi.encodeWithSelector(CotaToken.CarteiraJaBloqueada.selector, carteira);
        }
        _chamar(quem, abi.encodeCall(cota.bloquear, (carteira, motivoVazio ? "" : "FICTICIO")), esperado, 1);
    }

    function desbloquear(uint256 i, bool intruso, uint256 k) external {
        address quem = intruso ? _ator(k) : compliance;
        address carteira = _ator(i);
        bytes memory esperado;
        if (!cota.hasRole(cota.COMPLIANCE(), quem)) {
            esperado = _semPapel(quem, cota.COMPLIANCE());
        } else if (!bloqueadaPorEventos[carteira]) {
            esperado = abi.encodeWithSelector(CotaToken.CarteiraNaoBloqueada.selector, carteira);
        }
        _chamar(quem, abi.encodeCall(cota.desbloquear, (carteira)), esperado, 1);
    }

    // ------------------------------------------------------------------ previsão da resposta

    function _ator(uint256 i) internal view returns (address) {
        return atores[i % atores.length];
    }

    function _semPapel(address quem, bytes32 papel) internal pure returns (bytes memory) {
        return abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, quem, papel);
    }

    /// Resposta que o contrato deve dar a um movimento, na ordem em que ele confere: bloqueio de quem envia,
    /// bloqueio de quem recebe, valor zero, saldo. Vazio quer dizer "deve dar certo".
    /// O endereço zero (emissão e queima) nunca aparece como bloqueado no livro.
    function _erroDoMovimento(address de, address para, uint256 qtd) internal view returns (bytes memory) {
        if (bloqueadaPorEventos[de]) return abi.encodeWithSelector(CotaToken.CarteiraBloqueada.selector, de);
        if (bloqueadaPorEventos[para]) return abi.encodeWithSelector(CotaToken.CarteiraBloqueada.selector, para);
        if (qtd == 0) return abi.encodeWithSelector(CotaToken.QuantidadeZero.selector);
        if (de != address(0) && saldoPorEventos[de] < qtd) {
            return abi.encodeWithSelector(IERC20Errors.ERC20InsufficientBalance.selector, de, saldoPorEventos[de], qtd);
        }
        return "";
    }

    function _transferFrom(address quem, address de, address para, uint256 qtd) internal {
        bytes memory esperado;
        // A permissão não sai dos eventos (o OpenZeppelin 5 não emite Approval ao gastar), então vem da consulta.
        uint256 permitido = cota.allowance(de, quem);
        if (bloqueadaPorEventos[quem]) {
            esperado = abi.encodeWithSelector(CotaToken.CarteiraBloqueada.selector, quem);
        } else if (permitido != type(uint256).max && permitido < qtd) {
            esperado = abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, quem, permitido, qtd);
        } else {
            esperado = _erroDoMovimento(de, para, qtd);
        }
        _chamar(quem, abi.encodeCall(cota.transferFrom, (de, para, qtd)), esperado, 1);
    }

    // ------------------------------------------------------------------ chamada e livro

    /// Chama o contrato como `quem` e compara a resposta com a prevista. `esperado` vazio = deve dar certo e
    /// gerar exatamente `logsNoSucesso` logs.
    function _chamar(address quem, bytes memory dados, bytes memory esperado, uint256 logsNoSucesso) internal {
        vm.recordLogs();
        vm.prank(quem);
        (bool ok, bytes memory resposta) = address(cota).call(dados);
        Vm.Log[] memory logs = vm.getRecordedLogs();

        if (ok) {
            sucessos++;
            if (esperado.length != 0) _anotarInesperada("", esperado);
            if (logs.length != logsNoSucesso) logsInesperados++;
            _reproduzir(logs);
        } else if (esperado.length != 0 && keccak256(resposta) == keccak256(esperado)) {
            recusas[bytes4(resposta)]++;
        } else {
            _anotarInesperada(resposta, esperado);
        }
        _conferirBloqueadas();
    }

    function _anotarInesperada(bytes memory resposta, bytes memory esperado) internal {
        if (respostasInesperadas == 0) {
            primeiraRespostaInesperada = resposta;
            respostaQueEraEsperada = esperado;
        }
        respostasInesperadas++;
    }

    /// Passa pelos logs de uma transação na ordem do `logIndex`, como o indexador.
    function _reproduzir(Vm.Log[] memory logs) internal {
        for (uint256 i = 0; i < logs.length; i++) {
            if (logs[i].emitter != address(cota)) {
                logsInesperados++;
                continue;
            }
            bytes32 topico = logs[i].topics[0];
            if (topico == IERC20.Transfer.selector) {
                _reproduzirTransfer(logs, i);
            } else if (topico == CotaToken.Emissao.selector) {
                // O Transfer vindo do endereço zero precisa estar no log imediatamente anterior.
                (uint256 qtd,) = abi.decode(logs[i].data, (uint256, bytes32));
                if (i == 0 || !_ehTransfer(logs[i - 1], bytes32(0), logs[i].topics[1], qtd)) pareamentosQuebrados++;
            } else if (topico == CotaToken.Resgate.selector) {
                // O Transfer para o endereço zero precisa estar no log imediatamente anterior.
                uint256 qtd = abi.decode(logs[i].data, (uint256));
                if (i == 0 || !_ehTransfer(logs[i - 1], logs[i].topics[1], bytes32(0), qtd)) pareamentosQuebrados++;
            } else if (topico == CotaToken.Bloqueio.selector) {
                address carteira = address(uint160(uint256(logs[i].topics[1])));
                if (bloqueadaPorEventos[carteira]) bloqueiosForaDeOrdem++;
                bloqueadaPorEventos[carteira] = true;
                saldoNoBloqueio[carteira] = saldoPorEventos[carteira];
            } else if (topico == CotaToken.Desbloqueio.selector) {
                address carteira = address(uint160(uint256(logs[i].topics[1])));
                if (!bloqueadaPorEventos[carteira]) bloqueiosForaDeOrdem++;
                bloqueadaPorEventos[carteira] = false;
            } else if (topico != IERC20.Approval.selector) {
                logsInesperados++;
            }
        }
    }

    function _reproduzirTransfer(Vm.Log[] memory logs, uint256 i) internal {
        address de = address(uint160(uint256(logs[i].topics[1])));
        address para = address(uint160(uint256(logs[i].topics[2])));
        uint256 valor = abi.decode(logs[i].data, (uint256));

        if (valor == 0) transfersDeZero++;

        if (de == address(0)) {
            totalPorEventos += valor;
            // Emissão: o evento próprio vem no log seguinte, para a mesma carteira e com a mesma quantidade.
            if (i + 1 >= logs.length || !_ehEventoProprio(logs[i + 1], CotaToken.Emissao.selector, para, valor)) {
                pareamentosQuebrados++;
            }
        } else if (saldoPorEventos[de] < valor) {
            saldosNegativosPorEventos++;
            saldoPorEventos[de] = 0;
        } else {
            saldoPorEventos[de] -= valor;
        }

        if (para == address(0)) {
            if (totalPorEventos < valor) {
                saldosNegativosPorEventos++;
                totalPorEventos = 0;
            } else {
                totalPorEventos -= valor;
            }
            // Resgate: idem, com a carteira que queimou.
            if (i + 1 >= logs.length || !_ehEventoProprio(logs[i + 1], CotaToken.Resgate.selector, de, valor)) {
                pareamentosQuebrados++;
            }
        } else {
            saldoPorEventos[para] += valor;
        }
    }

    function _ehTransfer(Vm.Log memory log, bytes32 de, bytes32 para, uint256 valor) internal view returns (bool) {
        return log.emitter == address(cota) && log.topics[0] == IERC20.Transfer.selector && log.topics[1] == de
            && log.topics[2] == para && abi.decode(log.data, (uint256)) == valor;
    }

    /// Emissao e Resgate têm a carteira no primeiro tópico indexado e a quantidade na primeira palavra dos dados.
    function _ehEventoProprio(Vm.Log memory log, bytes32 assinatura, address carteira, uint256 qtd)
        internal
        view
        returns (bool)
    {
        if (log.emitter != address(cota) || log.topics[0] != assinatura) return false;
        if (log.topics[1] != bytes32(uint256(uint160(carteira)))) return false;
        bytes memory dados = log.data;
        uint256 qtdNoEvento;
        assembly {
            qtdNoEvento := mload(add(dados, 32))
        }
        return qtdNoEvento == qtd;
    }

    /// Depois de cada chamada: nenhuma carteira bloqueada pode ter saldo diferente do que tinha ao ser bloqueada.
    function _conferirBloqueadas() internal {
        for (uint256 k = 0; k < atores.length; k++) {
            address carteira = atores[k];
            if (bloqueadaPorEventos[carteira] && cota.balanceOf(carteira) != saldoNoBloqueio[carteira]) {
                saldosBloqueadosAlterados++;
            }
        }
    }
}

contract CotaTokenInvariantTest is Test {
    CotaToken internal cota;
    Operador internal operador;

    function setUp() public {
        address admin = makeAddr("admin");
        address emissor = makeAddr("emissor");
        address compliance = makeAddr("compliance");
        cota = new CotaToken(admin, emissor, compliance);
        operador = new Operador(cota, admin, emissor, compliance);
        targetContract(address(operador));
    }

    /// O saldo reconstruído só pelos logs é igual ao `balanceOf` de cada carteira, e os totais batem.
    function invariant_saldo_reconstruido_pelos_eventos_igual_ao_balanceOf() public view {
        uint256 soma;
        for (uint256 i = 0; i < operador.quantosAtores(); i++) {
            address carteira = operador.atores(i);
            assertEq(operador.saldoPorEventos(carteira), cota.balanceOf(carteira), "saldo pelos eventos x balanceOf");
            soma += cota.balanceOf(carteira);
        }
        assertEq(soma, cota.totalSupply(), "soma dos saldos x totalSupply");
        assertEq(operador.totalPorEventos(), cota.totalSupply(), "emitido menos resgatado, pelos eventos");
        assertEq(operador.saldosNegativosPorEventos(), 0, "Transfer tirando mais do que havia");
    }

    /// Emissao e Resgate vêm sempre colados ao seu Transfer (logs vizinhos), nenhum Transfer tem valor zero e
    /// nenhum evento fora do previsto aparece.
    function invariant_eventos_pareados_e_nenhum_transfer_de_zero() public view {
        assertEq(operador.pareamentosQuebrados(), 0, "Emissao ou Resgate sem o Transfer logo antes");
        assertEq(operador.transfersDeZero(), 0, "Transfer de valor zero");
        assertEq(operador.logsInesperados(), 0, "evento desconhecido ou em quantidade errada");
    }

    /// O saldo de uma carteira bloqueada não muda enquanto ela está bloqueada, o bloqueio lido dos eventos é o
    /// do contrato, e toda resposta do contrato foi a prevista (nenhuma recusa escondida).
    function invariant_bloqueio_congela_saldo_e_nenhuma_resposta_inesperada() public view {
        assertEq(operador.saldosBloqueadosAlterados(), 0, "saldo de carteira bloqueada mudou");
        assertEq(operador.bloqueiosForaDeOrdem(), 0, "Bloqueio ou Desbloqueio fora de ordem");
        for (uint256 i = 0; i < operador.quantosAtores(); i++) {
            address carteira = operador.atores(i);
            assertEq(operador.bloqueadaPorEventos(carteira), cota.bloqueada(carteira), "bloqueio pelos eventos");
            if (cota.bloqueada(carteira)) {
                assertEq(cota.balanceOf(carteira), operador.saldoNoBloqueio(carteira), "saldo congelado");
            }
        }
        assertEq(
            operador.respostasInesperadas(),
            0,
            string.concat(
                "resposta inesperada do contrato. Veio: ",
                vm.toString(operador.primeiraRespostaInesperada()),
                " Esperada: ",
                vm.toString(operador.respostaQueEraEsperada())
            )
        );
    }

    /// Roteiro fixo: prova que o operador chega a cada caminho, conta cada recusa esperada e mantém o livro.
    /// Índices dos atores: 0..2 carteiras, 3 emissor, 4 compliance, 5 admin, 6 estranho.
    function test_operador_conta_as_recusas_e_reproduz_os_logs() public {
        address c0 = operador.atores(0);
        address c1 = operador.atores(1);

        operador.emitir(0, 5_000_000, false, false, 0); // c0 recebe 5 cotas
        operador.emitir(0, 0, false, false, 0); // emissão de zero: recusada
        operador.emitir(0, 1, false, true, 6); // estranho tenta emitir: sem papel
        operador.forjarMovimentoDeZero(6, 0, 1, true); // estranho, transferFrom(c0, c1, 0): recusado
        operador.forjarMovimentoDeZero(6, 0, 0, false); // estranho, transfer(c0, 0): recusado
        operador.transferirDe(6, 0, 1, 1); // estranho sem permissão, 1 unidade
        operador.aprovar(0, 6, 2_000_000, false); // c0 permite 2 cotas ao estranho
        operador.transferirDe(6, 0, 1, 2_000_000); // agora passa: c0 -> c1
        operador.transferir(1, 1, 1_000_000); // c1 envia para si mesma: aceito
        operador.transferir(0, 1, 3_000_001); // acima do saldo de c0 (3 cotas)
        operador.resgatar(1, 500_000); // c1 resgata meia cota
        operador.bloquear(0, true, false, 0); // c0 bloqueada
        operador.bloquear(0, false, false, 0); // de novo: recusado
        operador.transferir(0, 1, 1); // c0 bloqueada tenta enviar
        operador.transferir(1, 0, 1); // c1 tenta enviar para a bloqueada
        operador.resgatar(0, 0); // bloqueada e zero: vale o bloqueio
        operador.desbloquear(0, true, 6); // estranho tenta desbloquear: sem papel
        operador.desbloquear(0, false, 0);
        operador.desbloquear(0, false, 0); // de novo: recusado

        assertEq(operador.sucessos(), 7, "sucessos");
        assertEq(operador.recusas(CotaToken.QuantidadeZero.selector), 3, "QuantidadeZero");
        assertEq(operador.recusas(IAccessControl.AccessControlUnauthorizedAccount.selector), 2, "sem papel");
        assertEq(operador.recusas(IERC20Errors.ERC20InsufficientAllowance.selector), 1, "sem permissao");
        assertEq(operador.recusas(IERC20Errors.ERC20InsufficientBalance.selector), 1, "sem saldo");
        assertEq(operador.recusas(CotaToken.CarteiraBloqueada.selector), 3, "CarteiraBloqueada");
        assertEq(operador.recusas(CotaToken.CarteiraJaBloqueada.selector), 1, "CarteiraJaBloqueada");
        assertEq(operador.recusas(CotaToken.CarteiraNaoBloqueada.selector), 1, "CarteiraNaoBloqueada");

        assertEq(operador.saldoPorEventos(c0), 3_000_000);
        assertEq(operador.saldoPorEventos(c1), 1_500_000);
        assertEq(operador.totalPorEventos(), 4_500_000);

        invariant_saldo_reconstruido_pelos_eventos_igual_ao_balanceOf();
        invariant_eventos_pareados_e_nenhum_transfer_de_zero();
        invariant_bloqueio_congela_saldo_e_nenhuma_resposta_inesperada();
    }
}
