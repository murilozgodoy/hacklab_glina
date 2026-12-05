# ADR 0028: A gestora aprova os cadeados, e um cadeado revogado não volta

- **Situação:** Aceita em 03/12 (opção "aditiva"). Na Sepolia em `0x3f4da56d3af960c502501d4e8ee3bfc948598a52` (bloco 12262788, verificado), com os 30 cadeados do cache aprovados no bloco 12262797
- **Data:** 03/12/2026
- **Quem:** Nader (B)
- **No CLAUDE.md:** seções 4.4, 6.1, 6.2, 11.1, 12 e 13

## Contexto
Até aqui, qualquer carteira registrava um cadeado no `Cadeados` e entrava na foto do dia se tivesse saldo. Um comprovante aceito dizia "quem gerou conhece o segredo de um cadeado com pelo menos X cotas", mas não dizia que esse cadeado era de um cliente que a gestora conhece. Num produto de verdade, a gestora faz o cadastro (KYC) do cliente antes de ele investir.

A decisão nasceu de uma conversa com um professor que dá aula de blockchain e usou a demo. Para um produto, ele recomendou ligar a identidade do cliente (CPF) à carteira, para ninguém se passar por outra pessoa, e trocar a chave de tempos em tempos.

Também faltava um jeito de anular um segredo vazado quando o próprio cliente não consegue agir (celular perdido junto com a carteira).

O caminho direto, mudar o `registrar` do `Cadeados` para só a gestora chamar, exige publicar outro `Cadeados`. Como o `ValorCota` anda em fila com as fotos (já na foto 2), ele também teria de ser republicado: 28 cadeados de novo, foto 1 de novo, cache, `/auditar`, variáveis da Vercel e o agendamento da foto do dia, na véspera da entrega e no dia do teste com pessoas.

## Decisão
1. **Contrato novo e à parte, `AprovacaoGestora`**, ao lado do `Cadeados` que já está na rede. A gestora (papel `EMISSOR`) chama `aprovar(impressoes[])` e `revogar(impressao, motivo)`. Só aprova impressão já registrada no `Cadeados`; uma lista com um problema não aprova nenhuma; aprovação não se repete; revogação exige motivo, que é um código curto e público (ex.: `CELULAR_PERDIDO`), nunca dado pessoal.
2. **Revogado nunca volta.** `NUNCA → APROVADA → REVOGADA`, sem volta. O segredo antigo fica inútil para sempre a partir da foto seguinte.
3. **A foto só inclui cadeados aprovados e não revogados**, quando o cache conhece o contrato (`contratos.aprovacao`). O indexador lê `aprovada(impressao)` no mesmo bloco dos saldos e grava `aprovada` em cada carteira com cadeado; o snapshot deixa de fora com o motivo `NAO_APROVADA`; a conferência do cache antes de publicar relê a aprovação; o `auditar-raiz` refaz a foto com a mesma regra. Sem `APROVACAO_ADDRESS`, tudo funciona como antes.
4. **O circuito não muda.** A árvore só tem cadeados aprovados, então um comprovante aceito já quer dizer "cliente verificado pela gestora", sem nome, CPF ou documento na blockchain nem na prova.
5. **Troca de cadeado:** a gestora revoga o antigo; o cliente registra um novo (`trocarCadeado`, no `Cadeados`); a gestora aprova o novo. Não há troca periódica por tempo: a criptografia não se desgasta com o uso. Troca serve para segredo vazado ou aparelho perdido.
6. **Comando:** `npm run gestora -w scripts -- aprovar` e `-- revogar <impressao> <MOTIVO>`; sem `--enviar`, só ensaio.

## Modelo de confiança
- **A gestora sabe qual cadeado é de qual cliente** (ela aprovou, e guarda a tabela "cliente → cadeado" fora da blockchain). Ela **não sabe quando, para quem nem para quê** o cliente gera um comprovante: o comprovante é feito no aparelho dele e não passa pela gestora, e a prova não diz qual cadeado foi usado.
- **A gestora pode excluir um cliente** das fotos seguintes (revogando). Isso fica público (evento `CadeadoRevogado`) e não apaga fotos antigas.
- **A gestora já era de confiança para publicar a raiz** e o preço. A aprovação não cria uma confiança nova; torna explícito, on-chain e auditável quem ela pôs na foto.
- **O registro carteira → cadeado continua público** no `Cadeados`, como antes.

## Alternativas descartadas
- **`registrar` só pela gestora, no próprio `Cadeados`:** é o desenho mais limpo e fica como próximo passo, mas exige republicar dois contratos na véspera da entrega.
- **Só documentar:** não entregaria a revogação, que é o que torna a troca de cadeado segura.
- **Troca periódica por prazo:** não melhora a segurança de um segredo que não vazou e obriga a pessoa a refazer o cadastro sem motivo.

## Consequências
- Uma transação da gestora aprova os 28 cadeados que já estão na Sepolia; a foto seguinte sai igual à anterior (mesmas linhas), mas passa a depender da aprovação.
- Comprovantes de fotos antigas continuam conferindo contra a raiz delas. Quem pede escolhe a foto (o pedido amarra o `snapshotId`) e usa a mais nova; nela o cadeado revogado não está, e o `/provar` não acha a linha.
- **Risco quântico (próximo passo).** O BN254, a curva da prova UltraHonk, cairia diante de um computador quântico grande o bastante. A ameaça é a de forjar provas no futuro; o segredo dos cadeados não é revelado pela prova (o Poseidon2 é um hash, resistente nesse cenário, com margem menor). A saída é trocar o sistema de prova por um pós-quântico (baseado em hash, como os STARKs) quando houver ferramenta madura no Noir. Hoje não se aplica a uma demo em rede de teste.
- Teste: `contracts/test/AprovacaoGestora.t.sol` (17) e `nucleo/test/aprovacao.test.ts` (9). Ensaio completo no Anvil em 03/12: setup, publicação do contrato, aprovação dos 30 cadeados, revogação de um, foto com 27 linhas e 1 `NAO_APROVADA`, `auditar-raiz` APROVADA (27 de 27).
- O selo "verificado pela gestora" no `/verificar` fica para depois da última sessão do teste com pessoas (telas congeladas).
