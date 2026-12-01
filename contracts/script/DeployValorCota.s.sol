// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {ValorCota} from "../src/ValorCota.sol";

/// Publica o ValorCota. Não publica nenhum valor: isso é feito depois, pelo script de setup.
///
/// A chave vem da variável de ambiente DEPLOYER_PRIVATE_KEY (nunca do código nem do repositório).
/// O papel ADMIN vem de ADMIN_ADDRESS; sem ela, fica com quem publica. Se ADMIN_ADDRESS existir e for o
/// endereço zero, o script para antes de enviar qualquer transação.
///
/// Local (Anvil):
///   forge script script/DeployValorCota.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
/// Sepolia: só com o ok do time (seção 11.1), com --rpc-url sepolia --verify.
contract DeployValorCota is Script {
    function run() external returns (ValorCota valor) {
        uint256 chave = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address quemPublica = vm.addr(chave);
        address admin = vm.envOr("ADMIN_ADDRESS", quemPublica);
        // Sem esta conferência, o zero só apareceria como CarteiraInvalida() na simulação do construtor,
        // sem dizer que a causa é a variável de ambiente.
        require(
            admin != address(0),
            unicode"ADMIN_ADDRESS é o endereço zero. Apague a variável (o ADMIN fica com quem publica) ou informe a carteira certa."
        );

        // Antes de enviar: quem vai mandar no contrato. O papel ADMIN publica e corrige valores e não tem volta
        // se for para a carteira errada.
        console.log("quem publica:", quemPublica);
        console.log(unicode"ADMIN que será usado:", admin);

        vm.startBroadcast(chave);
        valor = new ValorCota(admin);
        vm.stopBroadcast();

        console.log("ValorCota:", address(valor));
        // O bloco real da publicação (bloco inicial do indexador) está no recibo da transação, em broadcast/.
        console.log("bloco antes da publicacao:", block.number);
    }
}
