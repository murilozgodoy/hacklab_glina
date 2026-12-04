# ADR 0013: Foto pública, raiz recalculada no navegador e cadeados registrados por script

- **Situação:** Aceita e implementada
- **Data:** 30/11/2026
- **Quem:** Murilo
- **No CLAUDE.md:** seções 4.6 e 5.2 (Snapshot)

## Contexto
O `hashDaFoto` exigia servir o arquivo byte a byte igual e quebrava com qualquer reformatação. Já a página `/cadeado` com carteira real exige conectar carteira, o que o avaliador não consegue testar.

## Decisão proposta
- **O navegador recalcula a raiz** a partir do `foto.json` baixado e compara com a raiz on-chain (são 255 hashes, coisa de milissegundos). Sai o `hashDaFoto`.
- **Sem a página `/cadeado`.** As carteiras de exemplo são registradas pelo script de setup e trazem o segredo de demonstração embutido.

## Consequências
- O `foto.json` adulterado é recusado, porque a raiz não bate.
- Declarar no README que os segredos das carteiras de exemplo estão no site.
