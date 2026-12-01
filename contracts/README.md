# contracts

Contratos em Solidity (Foundry). Dono: pessoa A.

- `CotaToken`: ERC-20 com `decimals = 6`, papéis `EMISSOR`, `COMPLIANCE`, `ADMIN` e eventos próprios (`Emissao`, `Bloqueio`, `Desbloqueio`, `Resgate`).
- `Cadeados`: `registrar`, `trocarCadeado`, `publicarRaiz`.
- `ValorCota`: preço da cota e câmbio por snapshot, com versões e correções.

As interfaces de eventos estão na seção 6.1 do `CLAUDE.md`.

```bash
git submodule update --init --recursive   # baixa forge-std e OpenZeppelin
forge build
forge test
```
