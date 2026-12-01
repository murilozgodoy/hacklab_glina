// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {Cadeados} from "../src/Cadeados.sol";

/// Publica o Cadeados.
///
/// A chave vem da variável de ambiente DEPLOYER_PRIVATE_KEY (nunca do código nem do repositório).
/// O papel ADMIN (quem publica as raízes) vem de ADMIN_ADDRESS; sem ela, fica com quem publica.
///
/// Local (Anvil):
///   forge script script/DeployCadeados.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
/// Sepolia: só com o ok do time (seção 11.1), com --rpc-url sepolia --verify.
contract DeployCadeados is Script {
    function run() external returns (Cadeados cadeados) {
        uint256 chave = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address admin = vm.envOr("ADMIN_ADDRESS", vm.addr(chave));

        vm.startBroadcast(chave);
        cadeados = new Cadeados(admin);
        vm.stopBroadcast();

        console.log("Cadeados:", address(cadeados));
        console.log("ADMIN:", admin);
        console.log("bloco:", block.number);
    }
}
