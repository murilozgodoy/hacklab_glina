# ADR 0022: Poseidon2 (biblioteca e API) e constantes de domínio

- **Situação:** Aceita
- **Data:** 30/11/2026
- **Quem:** Nader (B), com a pesquisa do Gabriel (A)
- **No CLAUDE.md:** seções 5.2 (Árvore), 5.3 e 6.3

## Contexto
O risco número 1 do ZK é o Poseidon2 do TypeScript diferir do Poseidon2 do circuito: as raízes não bateriam e nenhum comprovante seria aceito. Em 30/11, Gabriel e Nader descobriram, cada um por um lado, três armadilhas:

1. **No Noir 1.0, o Poseidon2 saiu da biblioteca padrão.** `std::hash::poseidon2` não compila mais.
2. **O `bb.js` 6.x mudou a API.** As versões antigas recebiam uma lista de `Fr` e devolviam um `Fr`. A 6.x recebe bytes dentro de um objeto e devolve um objeto. Os exemplos antigos da internet não funcionam.
3. **O `bb.js` 6.x é publicado em `@aztec-foundation/bb.js`.** O `@aztec/bb.js` parou na 5.3.0 (ADR 0017).

Ainda faltava fixar os valores de `DOM_IMPRESSAO` e `DOM_NULLIFIER`. A seção 5.2 previa um script que gerasse os dois lados.

## Decisão

### Biblioteca e API
| Lado | O que usar |
| --- | --- |
| Noir | `use poseidon::poseidon2::Poseidon2;` do pacote `noir-lang/poseidon`, tag **v0.4.0** (Apache-2.0), e `Poseidon2::hash([a, b], 2)` |
| TypeScript | `BarretenbergSync` do `@aztec-foundation/bb.js` **6.0.0**: `api.poseidon2Hash({ inputs: [bytes32, bytes32] })` devolve `{ hash: Uint8Array }` |

- Os números entram como 32 bytes, big-endian, e precisam ser menores que o módulo do BN254. `paraBytes32` recusa qualquer valor fora disso.
- Ninguém chama o `bb.js` direto para fazer hash. Todo mundo usa `poseidon2`, `impressao` e `nullifier` de `nucleo/src/poseidon.ts`. Assim, a API do `bb.js` fica num lugar só.
- Prova de que os dois lados batem: `Poseidon2(1, 2) = 0x038682aa1cb5ae4e0a3f13da432a95c77c5c111f6f030faf9cad641ce1ed7383` no Noir e no TypeScript (teste em `nucleo/test/poseidon.test.ts`).

### Constantes de domínio
- **`DOM_IMPRESSAO = 1`** e **`DOM_NULLIFIER = 2`**, valores definitivos.
- Ficam em dois arquivos: `circuits/src/constantes.nr` e `nucleo/src/constantes.ts`.
- **No lugar do script gerador, um teste:** `nucleo/test/constantes.test.ts` lê o arquivo do Noir e falha se algum valor divergir. Conferido: trocando `DOM_NULLIFIER` para 3 no Noir, o teste falha.
- **Não mudar depois da primeira foto publicada.** Com outro `DOM_IMPRESSAO`, as impressões já registradas no contrato deixariam de valer.

## Alternativas descartadas
- **Script que gera os dois arquivos:** mais uma peça para manter, só para duas constantes. O teste dá a mesma garantia.
- **Valores derivados de texto (ex.: hash de "glina.impressao"):** não protege mais do que 1 e 2. O que separa os usos é os dois valores serem diferentes, e 1 e 2 são fáceis de conferir a olho no circuito.
- **`std::hash::poseidon2`:** não existe no Noir 1.0.0.

## Consequências
- Atualizar o `bb.js` ou o pacote `poseidon` quebra o teste do `Poseidon2(1, 2)` antes da demo, não durante.
- O Gabriel usa os mesmos valores no `circuits/vetores.json`, e o Murilo usa `nucleo/src/poseidon.ts` na árvore.

## Adendo de 30/11: a dependência `poseidon` fica presa por tag
A revisão independente da sessão do Gabriel apontou que uma tag do git pode ser movida e que o nargo não aceita hash de commit. A alternativa seria copiar a biblioteca para o repositório como dependência `path`.

**Decisão (Nader):** manter a tag `v0.4.0` por enquanto. Motivos:
- dois testes pegam qualquer troca do hash: `Poseidon2(1, 2)` no `nucleo/` e `Poseidon2(4, 8)` (referência publicada pelo próprio bb.js) no vetor cruzado;
- o circuito compilado é versionado em `circuits/compilado/`, então o site e os testes do `nucleo/` não baixam a biblioteca;
- copiar o código de terceiros para o repositório é mais um item para declarar e manter.

Se sobrar tempo depois da base publicada, reavaliar a cópia local.
