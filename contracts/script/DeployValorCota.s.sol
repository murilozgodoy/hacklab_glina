// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {ValorCota} from "../src/ValorCota.sol";

/// Publica o ValorCota. Não publica nenhum valor: isso é feito depois, pelo script de setup.
///
/// A chave vem da variável de ambiente DEPLOYER_PRIVATE_KEY (nunca do código nem do repositório).
/// O papel ADMIN vem de ADMIN_ADDRESS; sem ela, fica com quem publica.
///
/// Local (Anvil):
///   forge script script/DeployValorCota.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
/// Sepolia: só com o ok do time (seção 11.1), com --rpc-url sepolia --verify.
contract DeployValorCota is Script {
    function run() external returns (ValorCota valor) {
        uint256 chave = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address admin = vm.envOr("ADMIN_ADDRESS", vm.addr(chave));

        vm.startBroadcast(chave);
        valor = new ValorCota(admin);
        vm.stopBroadcast();

        console.log("ValorCota:", address(valor));
        console.log("ADMIN:", admin);
        // O bloco real da publicação (bloco inicial do indexador) está no recibo da transação, em broadcast/.
        console.log("bloco antes da publicacao:", block.number);
    }
}
