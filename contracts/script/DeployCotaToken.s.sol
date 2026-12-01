// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {CotaToken} from "../src/CotaToken.sol";

/// Publica o CotaToken.
///
/// A chave vem da variável de ambiente DEPLOYER_PRIVATE_KEY (nunca do código nem do repositório).
/// Os papéis vêm de ADMIN_ADDRESS, EMISSOR_ADDRESS e COMPLIANCE_ADDRESS; sem elas, ficam com quem publica.
///
/// Local (Anvil):
///   forge script script/DeployCotaToken.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
/// Sepolia: só com o ok do time (seção 11.1), com --rpc-url sepolia --verify.
contract DeployCotaToken is Script {
    function run() external returns (CotaToken cota) {
        uint256 chave = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address quemPublica = vm.addr(chave);
        address admin = vm.envOr("ADMIN_ADDRESS", quemPublica);
        address emissor = vm.envOr("EMISSOR_ADDRESS", quemPublica);
        address compliance = vm.envOr("COMPLIANCE_ADDRESS", quemPublica);

        vm.startBroadcast(chave);
        cota = new CotaToken(admin, emissor, compliance);
        vm.stopBroadcast();

        console.log("CotaToken:", address(cota));
        console.log("bloco:", block.number);
    }
}
