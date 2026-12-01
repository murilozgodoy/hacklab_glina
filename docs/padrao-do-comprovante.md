# O comprovante de patrimônio mínimo como padrão aberto

**Para quem é.** Para uma gestora de fundo tokenizado, ou para quem faz software para ela, que queira emitir comprovantes como os da demo, e para quem queira conferir um comprovante sem confiar neste site. Tudo aqui descreve o que já roda na demo (https://hacklab-glina.vercel.app) e no código deste repositório. Nada é proposta.

**Em uma frase.** A gestora publica todo dia, num contrato público, um resumo (a raiz) da lista "cadeado e saldo" das cotas. O investidor prova, no próprio aparelho, que um dos cadeados da lista é dele e que o saldo dele é pelo menos o pedido, sem dizer qual. Quem pediu confere a prova contra a raiz publicada.

**O que o comprovante prova:** quem o gerou conhece o segredo de um cadeado registrado, e esse cadeado tinha, na foto daquela data, pelo menos o mínimo pedido em cotas, para aquele pedido.

**O que não prova:** lastro, pagamento, renda, patrimônio fora do fundo, nem quem é a pessoa. Preço e câmbio são os publicados pela gestora. A técnica não é nova (exchanges provam reservas assim, e o Semaphore usa o mesmo mecanismo): o novo é levá-la a cotas tokenizadas e ao investidor comum.

---

## 1. Os três papéis

| Papel | Faz | Precisa confiar em |
| --- | --- | --- |
| **Gestora** | Publica a foto diária (a lista e a raiz) e o preço da cota com o câmbio | Ninguém |
| **Investidor** | Registra um cadeado uma vez; gera o comprovante no próprio aparelho | Só no registro público, que ele mesmo confere |
| **Quem pede** (imobiliária, banco) | Gera um pedido; confere o comprovante | Só no registro público e na raiz que ele mesmo lê |

Não há servidor no meio: o pedido e o comprovante viajam no link, depois do `#`, que o navegador não envia a servidor nenhum.

## 2. O cadeado

Os saldos são públicos. Se bastasse a carteira, qualquer pessoa comprovaria o saldo de outra. Por isso o investidor tem um segredo, que fica no aparelho dele, e registra no contrato só a impressão desse segredo.

- `impressao = Poseidon2(DOM_IMPRESSAO, segredo)`, com `DOM_IMPRESSAO = 1`.
- A própria carteira registra a impressão no contrato `Cadeados`: `registrar(bytes32 impressao)`, uma por carteira.
- O contrato recusa impressão zero, impressão já usada (por qualquer carteira, para sempre) e impressão maior ou igual ao módulo do campo BN254. Quem perdeu o segredo usa `trocarCadeado(bytes32 nova)`.

## 3. A foto do dia

A gestora monta a lista de quem tem cadeado e saldo maior que zero e não está bloqueado, num bloco final da rede, e publica:

**No contrato `Cadeados`:** `publicarRaiz(snapshotId, raiz, bloco, nFolhas)`. As fotos são numeradas em sequência a partir de 1, e uma foto publicada não se corrige: só a seguinte a substitui. Leitura: `raizDe(snapshotId)` e `ultimoSnapshot()`.

**Num arquivo público** (`/fotos/<snapshotId>.json`):

```json
{
  "snapshotId": 1,
  "bloco": 12249980,
  "dataISO": "2026-12-01",
  "profundidade": 8,
  "folhas": [["0x0041e2…2aef", "2475500000"], …],
  "txRaiz": "0x35a6…8fdf"
}
```

- `folhas`: pares `[impressão em hexadecimal, saldo em unidades mínimas]`, em ordem estritamente crescente de impressão como inteiro. No máximo 256.
- `dataISO`: o dia, em Brasília, do bloco da foto.
- `txRaiz` (opcional): a transação que publicou a raiz.

**A árvore** (o que dá a raiz), escrita à mão e igual nos dois lados (TypeScript e circuito):

- profundidade fixa 8, ou seja, 256 posições;
- folha real = `Poseidon2(impressao, saldo)`; as folhas ocupam as posições 0 a n−1, na ordem do arquivo; as posições vazias valem 0;
- nó interno = `Poseidon2(esquerda, direita)`; são sempre 255 hashes;
- no nível k, o bit k da posição diz se o nó está à direita (1) ou à esquerda (0).

Quem baixa o arquivo refaz a raiz e só segue se ela for igual à do contrato.

## 4. O preço da cota

O comprovante é pedido em reais, e o circuito trabalha em cotas. A gestora publica, para cada foto, o preço da cota em dólar e o câmbio, no contrato `ValorCota`:

- `publicar(snapshotId, dataISO, precoCotaUSD6, cambioBRLporUSD6)`: versão 1;
- `corrigir(snapshotId, novoPreco, novoCambio, motivo)`: versões 2, 3, …, com motivo obrigatório e sem apagar o histórico;
- leitura: `versaoAtual(snapshotId)`, `valorDe(snapshotId, versao)` e `motivoDe(snapshotId, versao)`.

Todos os valores têm 6 casas decimais, em inteiros: `10200000` é US$ 10,20.

## 5. O pedido

Quem pede escolhe o motivo e o valor em reais. O pedido leva:

| Campo | O que é |
| --- | --- |
| `motivo` | `ALUGUEL` (1), `FINANCIAMENTO` (2), `EMPRESTIMO` (3), `INVESTIDOR_QUALIFICADO` (4) |
| `valorBRL6` | valor em reais, com 6 casas |
| `snapshotId`, `versaoValor` | a foto e a versão do preço usadas na conta |
| `aleatorio` | número sorteado, menor que o módulo do campo |
| `desafio` | `Poseidon2(código do motivo, valorBRL6, snapshotId, versaoValor, aleatorio)` |
| `minimo` | o mínimo em unidades mínimas de cota, calculado como abaixo |

**De reais para cotas**, só com inteiros:

- "pelo menos": `minimo = teto(valorBRL6 × 10^12 ÷ (precoCotaUSD6 × cambioBRLporUSD6))`. Arredondar para cima nunca confirma quem ficou abaixo;
- "mais de" (investidor qualificado): `minimo = piso(...) + 1`.

**No link**, depois do `#`, os campos vão separados por ponto, sempre terminando em algarismo, porque aplicativos de mensagem cortam pontuação do fim de um link:

- `p1.<motivo>.<valorBRL6>.<snapshotId>.<versaoValor>.<aleatorio>.<desafio>.<minimo>`, com `aleatorio` e `desafio` em base64url de 32 bytes (big-endian);
- `p2.…`: os mesmos campos, todos em decimal, só algarismos e pontos (o WhatsApp formata `_` e `-` e quebra o link);
- extras opcionais, depois do código: `&ate=<validade em segundos Unix>` e `&wa=<número>` ou `&email=<endereço>`, o contato para a resposta voltar. Eles não entram em servidor nenhum.

## 6. O comprovante

Uma prova de conhecimento zero (UltraHonk, sobre a curva BN254), gerada no aparelho do investidor.

**Privado:** `segredo`, `saldo` (u64), `indice`, `caminho[8]`.
**Público:** `raiz`, `minimo`, `desafio`. **Saída pública:** `nullifier`.

O circuito garante:

1. `impressao = Poseidon2(1, segredo)`;
2. `folha = Poseidon2(impressao, saldo)`, e a folha, subindo pelo `caminho` conforme os bits do `indice`, dá a `raiz`;
3. `saldo >= minimo`, comparado como inteiro de 64 bits (nunca no campo, onde um "negativo" daria a volta);
4. `nullifier = Poseidon2(2, segredo, desafio)`.

O investidor confere o pedido antes de gerar: o mínimo tem de bater com o valor mostrado, para um pedido não exibir "R$ 60 mil" e cobrar mais por baixo.

**No link de volta:**

- `r1.<versaoCircuito>.<snapshotId>.<raiz>.<desafio>.<nullifier>.<prova>.<minimo>`, com os elementos do campo em base64url de 32 bytes e a prova em base64url (14.656 bytes);
- `r2.…`: os mesmos campos em decimal, com a prova em base32 (RFC 4648, sem preenchimento: só `A–Z`, `2–7` e pontos). Cerca de 23,7 mil caracteres.

## 7. A conferência

Quem pediu confere cinco coisas e só diz "Confirmado" se todas passarem:

1. **a prova é válida** para as entradas públicas, com a chave de verificação do circuito;
2. **a raiz é a publicada** no `Cadeados` para aquele `snapshotId`;
3. **o código do pedido é o que ele gerou** (ele guarda o pedido);
4. **o mínimo é o que ele mesmo recalcula** com o preço e o câmbio do `ValorCota`, na `versaoValor` do pedido (se houver versão mais nova, avisa);
5. **o `nullifier`:** o mesmo comprovante aberto de novo continua aceito, com aviso. Outro comprovante para o mesmo pedido é recusado, porque o pedido é de uso único. O pedido vale 24 horas.

Três respostas possíveis, nunca misturadas: **confirmado**, **não confirmado** (com o motivo) e **não foi possível conferir** (rede fora do ar, comprovante cortado no caminho). Erro de consulta nunca vira "não confirmado".

## 8. Auditoria por qualquer pessoa

**No navegador, sem instalar nada:** a página `/auditar` da demo (https://hacklab-glina.vercel.app/pt/auditar) baixa a lista, refaz a raiz no aparelho e mostra ao lado a que o contrato guarda. Ela também deixa tentar quatro fraudes contra um comprovante de verdade.

**No terminal**, só com dados públicos, sem chave:

```bash
git clone https://github.com/murilozgodoy/hacklab_glina.git && cd hacklab_glina
npm install
cp .env.example .env
npm run auditar-raiz -w scripts -- 1
```

O comando recalcula a raiz a partir do arquivo da foto, compara com a do contrato e confere o número, o bloco, a quantidade de linhas e a data. Com o cache guardado ao lado da foto, refaz a lista inteira a partir dos saldos e dos cadeados lidos da rede. Em 01/12, na Sepolia: aprovada, 28 de 28 linhas iguais.

## 9. Parâmetros fixos

Mudar qualquer um deles muda as raízes e as provas. Por isso ficam fixos desde a primeira foto.

| Parâmetro | Valor |
| --- | --- |
| Campo | BN254, módulo `21888242871839275222246405745257275088548364400416034343698204186575808495617` |
| Hash | Poseidon2 do `noir-lang/poseidon` v0.4.0 (circuito), igual ao `poseidon2Hash` do `@aztec-foundation/bb.js` 6.0.0 (conferido por teste de vetor cruzado) |
| Constantes de domínio | `DOM_IMPRESSAO = 1`, `DOM_NULLIFIER = 2` |
| Árvore | profundidade 8 (256 posições), completada com zeros |
| Casas decimais | 6 (cotas, preço, câmbio e reais) |
| Circuito | versão 1, nargo 1.0.0, compilado em `circuits/compilado/comprovante.json`; prova UltraHonk do bb 6.0.0, 14.656 bytes |

## 10. Para outra gestora adotar

1. Publicar os contratos (ou equivalentes com as mesmas leituras): `Cadeados` e `ValorCota`, além do token da cota.
2. Deixar cada investidor registrar o próprio cadeado.
3. Todo dia: ler os saldos num bloco final, montar a lista, publicar a raiz e o arquivo da foto e, em seguida, o preço do dia.
4. Usar as telas deste repositório ou qualquer outra que siga os formatos das seções 5 e 6.

## 11. Limites que valem para qualquer adoção

- O cadastro do cadeado é público: qualquer um vê quais carteiras têm cadeado.
- A privacidade depende do tamanho do grupo. Se poucas carteiras alcançam o valor, o comprovante aponta para poucas; a tela avisa abaixo de 5.
- O comprovante não é ligado à pessoa: quem tem o segredo pode gerar para o pedido feito a outra pessoa.
- A foto vale para a data dela, não para agora. Foto publicada não se corrige.
- Cabem 256 cadeados por foto nesta versão. Mais que isso pede uma árvore maior, e então um circuito novo.

## Implementação de referência

| O quê | Onde |
| --- | --- |
| Contratos | `contracts/src/` (`CotaToken`, `Cadeados`, `ValorCota`) |
| Circuito | `circuits/src/main.nr` |
| Árvore, foto, pedido, conversão, conferência | `nucleo/src/arvore.ts`, `foto.ts`, `pedido.ts`, `conversao.ts`, `conferencia.ts` |
| Foto do dia e auditoria | `scripts/snapshot.ts`, `scripts/auditar-raiz.ts` |
| Telas | `web/app/[locale]/provar`, `verificar` e `pedir` |
| Decisões | `docs/adr/` (0004, 0010, 0022, 0023, 0024 e 0025) |
