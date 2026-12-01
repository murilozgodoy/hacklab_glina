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
/// Sepolia: só com o ok do time (seção 11.1), com --rpc-url sepolia --verify. O comando completo, com as
/// variáveis do .env da raiz, está no contracts/README.md.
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
        // block.number aqui é o topo da rede na hora da simulação, NÃO o bloco em que o contrato foi publicado:
        // a transação entra num bloco seguinte. Por ser anterior à publicação, serve como bloco inicial do
        // indexador (nenhum evento fica de fora). O bloco real da publicação está no recibo, em
        // broadcast/DeployCotaToken.s.sol/<chainId>/run-latest.json (.receipts[0].blockNumber, em hexadecimal).
        console.log(unicode"bloco antes da publicação (seguro como bloco inicial do indexador):", block.number);
    }
}
