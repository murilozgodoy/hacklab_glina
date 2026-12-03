// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {AprovacaoGestora} from "../src/AprovacaoGestora.sol";

/// Publica a AprovacaoGestora ao lado do Cadeados que já está na rede (ADR 0028).
///
/// A chave vem de DEPLOYER_PRIVATE_KEY (nunca do código nem do repositório). A gestora (ADMIN e EMISSOR)
/// vem de ADMIN_ADDRESS; sem ela, fica com quem publica. CADEADOS_ADDRESS é o Cadeados já publicado.
///
/// Local (Anvil):
///   forge script script/DeployAprovacaoGestora.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
/// Sepolia: só com o ok do time, com --rpc-url sepolia --broadcast --verify.
contract DeployAprovacaoGestora is Script {
    function run() external returns (AprovacaoGestora aprovacao) {
        uint256 chave = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address gestora = vm.envOr("ADMIN_ADDRESS", vm.addr(chave));
        address cadeados = vm.envAddress("CADEADOS_ADDRESS");

        vm.startBroadcast(chave);
        aprovacao = new AprovacaoGestora(gestora, cadeados);
        vm.stopBroadcast();

        console.log("AprovacaoGestora:", address(aprovacao));
        console.log("Gestora (ADMIN e EMISSOR):", gestora);
        console.log("Cadeados:", cadeados);
    }
}
