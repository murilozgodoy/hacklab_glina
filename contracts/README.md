# contracts

Contratos em Solidity (Foundry). Dono: pessoa A.

- `CotaToken`: ERC-20 com `decimals = 6`, papéis `EMISSOR`, `COMPLIANCE`, `ADMIN` e eventos próprios (`Emissao`, `Bloqueio`, `Desbloqueio`, `Resgate`).
- `Cadeados`: `registrar`, `trocarCadeado`, `publicarRaiz`.
- `ValorCota`: preço da cota e câmbio por snapshot, com versões e correções.

As interfaces de eventos estão na seção 6.1 do `CLAUDE.md`. As regras do `CotaToken` estão no ADR 0023.

```bash
git submodule update --init --recursive   # baixa forge-std e OpenZeppelin
forge build
forge test
```

Compilador fixado no `foundry.toml`: solc 0.8.39, `evm_version = "cancun"`, otimizador com 200 execuções. São os mesmos valores a informar na verificação do explorador.

## `CotaToken`: regras que o site e o indexador precisam conhecer

- **Movimento de valor zero é recusado**, com o erro `QuantidadeZero()` (seletor `0xc5e388ba`): emissão, resgate, `transfer` e `transferFrom`. É um desvio proposital do EIP-20, que manda tratar transferência de 0 como normal. Motivo: `transferFrom(carteira, x, 0)` não precisa de permissão e `transfer(carteira, 0)` não precisa de saldo, então qualquer pessoa gravaria um `Transfer` de 0 no histórico de outra carteira. Consequência para o indexador: não existe `Transfer` de valor 0 neste contrato.
- **Carteira bloqueada** não envia, não recebe, não resgata, não recebe emissão e não move cotas de terceiros. O erro é `CarteiraBloqueada(address)` (seletor `0xb68e07ad`) e vem antes da conferência do valor: a carteira bloqueada vê sempre esse erro, mesmo com valor zero. `approve` continua permitido.
- **Enviar para si mesma** com valor maior que zero é aceito: gera um `Transfer` com origem e destino iguais e não muda o saldo.
- Na mesma transação, o `Transfer` vem logo antes do `Emissao` ou do `Resgate` (índices de log vizinhos).

## Publicar

A chave vem de `DEPLOYER_PRIVATE_KEY`. Os papéis vêm de `ADMIN_ADDRESS`, `EMISSOR_ADDRESS` e `COMPLIANCE_ADDRESS`; vazias ou ausentes, o papel fica com a carteira que publica.

Local, com o `anvil` rodando em outro terminal (a chave é uma das chaves públicas de desenvolvimento que o próprio `anvil` imprime ao iniciar):

```bash
DEPLOYER_PRIVATE_KEY=<chave de desenvolvimento do anvil> \
  forge script script/DeployCotaToken.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
```

Sepolia, **só com o ok do time** (seção 11.1 do `CLAUDE.md`). O `.env` fica na raiz do repositório e o `forge` roda em `contracts/`, então as variáveis precisam ser exportadas antes; sem isso o `foundry.toml` não resolve `${SEPOLIA_RPC_URL}` nem `${ETHERSCAN_API_KEY}`:

```bash
cd contracts
set -a; source ../.env; set +a
forge script script/DeployCotaToken.s.sol --rpc-url sepolia --broadcast --verify
```

O script imprime o endereço e o **bloco antes da publicação**, que é o topo da rede na hora da simulação. Ele serve como `BLOCO_INICIAL` do indexador, porque é anterior ao contrato e nenhum evento fica de fora. O bloco real da publicação está no recibo:

```bash
jq -r '.receipts[0].blockNumber' broadcast/DeployCotaToken.s.sol/11155111/run-latest.json   # em hexadecimal
```

## Limitações conhecidas do `CotaToken`

- **O `ADMIN` pode trancar a administração.** Se a única carteira com o papel `ADMIN` chamar `renounceRole`, ninguém mais concede nem revoga papéis, e não há como desfazer. Quem já tinha `EMISSOR` ou `COMPLIANCE` continua com o papel.
- **Carteira bloqueada mantém os papéis.** O bloqueio trava as cotas da carteira, não o que ela pode fazer pelos papéis: um `EMISSOR` bloqueado ainda emite para outras carteiras, e um `COMPLIANCE` bloqueado ainda bloqueia, desbloqueia e pode desbloquear a si mesmo. Para tirar o poder de alguém, o `ADMIN` revoga o papel.
- **Integrações que dependem de transferência de 0** não funcionam com este contrato (desvio do EIP-20 descrito acima).

Os três comportamentos têm teste em `test/CotaToken.t.sol`.

## Testes

- `test/CotaToken.t.sol`: um teste por regra (emissão, transferência, valor zero, bloqueio, desbloqueio, resgate, papéis) e dois testes com valores sorteados.
- `test/CotaToken.invariant.t.sol`: operações aleatórias com qualquer ator chamando. O teste reconstrói saldos e bloqueios só pelos logs, como o indexador, e confere com o contrato; prevê a resposta exata de cada chamada, conta as recusas esperadas e falha com qualquer resposta fora do previsto.
