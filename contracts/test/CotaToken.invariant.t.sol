// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {CotaToken} from "../src/CotaToken.sol";

/// Faz operações aleatórias (emitir, transferir, resgatar, bloquear, desbloquear) entre poucas carteiras.
/// As chamadas que o contrato recusa (carteira bloqueada, saldo insuficiente) são ignoradas, como na vida real.
contract Operador is Test {
    CotaToken internal cota;
    address internal emissor;
    address internal compliance;
    address[] public carteiras;

    constructor(CotaToken _cota, address _emissor, address _compliance) {
        cota = _cota;
        emissor = _emissor;
        compliance = _compliance;
        carteiras.push(makeAddr("c0"));
        carteiras.push(makeAddr("c1"));
        carteiras.push(makeAddr("c2"));
        carteiras.push(makeAddr("c3"));
    }

    function quantasCarteiras() external view returns (uint256) {
        return carteiras.length;
    }

    function emitir(uint256 i, uint256 qtd) external {
        address para = carteiras[i % carteiras.length];
        qtd = bound(qtd, 1, 1e15);
        vm.prank(emissor);
        try cota.emitir(para, qtd, bytes32(qtd)) {} catch {}
    }

    function transferir(uint256 i, uint256 j, uint256 qtd) external {
        address de = carteiras[i % carteiras.length];
        address para = carteiras[j % carteiras.length];
        qtd = bound(qtd, 0, cota.balanceOf(de));
        vm.prank(de);
        try cota.transfer(para, qtd) {} catch {}
    }

    function resgatar(uint256 i, uint256 qtd) external {
        address de = carteiras[i % carteiras.length];
        uint256 saldo = cota.balanceOf(de);
        if (saldo == 0) return;
        qtd = bound(qtd, 1, saldo);
        vm.prank(de);
        try cota.resgatar(qtd) {} catch {}
    }

    function bloquear(uint256 i) external {
        vm.prank(compliance);
        try cota.bloquear(carteiras[i % carteiras.length], "FICTICIO") {} catch {}
    }

    function desbloquear(uint256 i) external {
        vm.prank(compliance);
        try cota.desbloquear(carteiras[i % carteiras.length]) {} catch {}
    }
}

contract CotaTokenInvariantTest is Test {
    CotaToken internal cota;
    Operador internal operador;

    function setUp() public {
        address emissor = makeAddr("emissor");
        address compliance = makeAddr("compliance");
        cota = new CotaToken(makeAddr("admin"), emissor, compliance);
        operador = new Operador(cota, emissor, compliance);
        targetContract(address(operador));
    }

    /// A soma dos saldos de todas as carteiras é sempre o total emitido menos o resgatado.
    function invariant_soma_dos_saldos_igual_ao_total() public view {
        uint256 soma;
        for (uint256 i = 0; i < operador.quantasCarteiras(); i++) {
            soma += cota.balanceOf(operador.carteiras(i));
        }
        assertEq(soma, cota.totalSupply());
    }
}
