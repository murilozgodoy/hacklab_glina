# Roteiro do vídeo (rascunho para o selo, quarta à noite)

Dono: Gabriel (A). Base: seção 14 do `CLAUDE.md`. Meta: **2min40**, nunca mais de 3 min. Português, com legendas.

**Regras que valem para o vídeo inteiro** (seções 2.6, 4.2 e 14):

- Mostrar a solução, não o rosto.
- A demo roda de verdade, no link público, com os dados da Sepolia. Nada de slide no lugar da tela.
- Nenhuma palavra técnica até 2:15: nada de "prova", "ZK", "hash", "token", "wallet", "Merkle", "circuito".
- Só números reais. Onde ainda não há número, o roteiro deixa um `[PENDENTE]`, e o vídeo **não sai** com ele.
- Publicar como **não listado** no YouTube; nunca privado.

## Os fatos que o vídeo usa (conferidos em 01/12 na Sepolia)

| Fato | Valor | De onde |
| --- | --- | --- |
| Carteira de exemplo "aportes" | 1.500 cotas. Entraram 1.000, 300 e 250 (emissões); saíram 45 numa transferência e 5 num resgate; houve também uma transferência de 5 para a própria conta, que não muda o saldo (conferido no cache em 01/12, 15h48) | `web/public/cache.json` |
| Valor em reais da "aportes" | R$ 76.500 (1.500 × US$ 10,20 × R$ 5,00, preço e câmbio **fictícios**) | `ValorCota`, foto 1, versão 2 |
| Bloqueio | Motivo "Revisão cadastral pendente (dado fictício)", com 4 tentativas recusadas ligadas à carteira | cache, `tentativasRecusadas` |
| Preço corrigido | De US$ 10,02 para US$ 10,20, com o motivo "Erro de digitação no preço da cota (dado fictício)" | `ValorCota`, versões 1 e 2 |
| Foto do dia | 01/12/2026, 28 cadeados; a raiz está publicada no contrato `Cadeados`; a auditoria confere 28 de 28 linhas | `auditar-raiz 1` |
| Grupo de quem tem pelo menos R$ 60 mil | 18 cadeados | snapshot |
| Grupo de quem tem mais de R$ 1 milhão | 9 cadeados | snapshot |
| Tempo do comprovante | Gerar: cerca de 2 s. Conferir: cerca de 3 s. Medido num notebook, no Chromium, em 01/12 | sessão da `/cota` |
| Tempo no celular | `[PENDENTE]`: medir no iPhone em `/pt/diagnostico`, depois da Vercel | Nader |
| Teste com pessoas | `[PENDENTE]`: x de 5 entenderam o extrato; x de 5 geraram o comprovante sozinhas | teste de quarta e quinta |
| Teste cronometrado | `[PENDENTE]`: quanto tempo cada pessoa levou para achar o saldo no explorador e na página | idem |
| Nome do projeto | `[PENDENTE]`: não pode ser "Cota Clara" | time |

## Cenas

**Revisão de 02/12 (auditoria do ponto de vista da banca).** O enunciado do D-5 pede o extrato, não o comprovante. Por isso o extrato ganhou tempo: as cenas 1 a 3 vão até 1:40 (cerca de 60% do vídeo), com os pontos de atenção e as mensagens de erro; o comprovante ficou com 35 s e a parte técnica com 20 s. Com a foto de 02/12, o valor da carteira "aportes" passou a cerca de **R$ 77 mil** (1.500 × US$ 10,23 × R$ 5,02); ler o número que aparecer na tela no dia da gravação.

As falas são para ler em voz calma, cerca de 150 palavras por minuto. O tempo de cada cena já conta a fala.

### 1. 0:00–0:20 · A Maria e o problema
- **Tela:** a página inicial (`/pt`) com a Lina.
- **Fala:** "A Maria tem 55 anos e investe em cotas de um fundo, registradas numa rede pública. Ela foi alugar um apartamento, e a imobiliária pediu o extrato inteiro dela: tudo o que tem, de onde veio e para onde foi."
- **Legenda de apoio:** "Para alugar, pediram o extrato inteiro."

### 2. 0:20–0:35 · O registro que ninguém consegue ler
- **Tela:** a emissão de 1.000 cotas da carteira "aportes" no Etherscan, com o `Transfer` e o `value` de seis zeros: https://sepolia.etherscan.io/tx/0x81a1a76d9ea4e2f9605c001e532c8c502ce4077b3b802778c537b25aa43abaf1. **Gravar à mão**, porque o Etherscan barra navegador automático com uma página anti-robô. Quadros de referência das outras cenas: em 01/12 na sessão da `/cota`, a 390 px.
- **Fala:** "E quando ela tenta conferir as próprias cotas nesse registro público, é isto que encontra."
- **Se o teste cronometrado já tiver número:** "Das 5 pessoas que testaram, `[PENDENTE]` acharam o saldo aqui em 2 minutos."

### 3. 0:35–1:40 · O extrato que ela entende
- **Tela:** `/pt/cota`, botão da carteira "aportes".
- **Fala:**
  > "Na nossa página, ela vê o mesmo registro em português simples. Tem 1.500 cotas, cerca de 77 mil reais, e o site confere sozinho, na hora, se o registro público ainda diz o mesmo. Cada frase tem um selo: o verde é o que o próprio registro garante, como 'você recebeu 1.000 cotas emitidas neste contrato'. O amarelo é o que a gestora informa, como o preço da cota, que inclusive foi corrigido, e o motivo está aqui. Um toque em 'Ver registro original' abre a transação no explorador; em 'Ver detalhes', ela vê a frase lado a lado com o registro."
- **Ações na tela, nesta ordem:**
  1. o saldo e o valor em reais;
  2. a linha do tempo com os selos;
  3. abrir "Ver detalhes" numa frase (a frase lado a lado com o registro);
  4. o preço corrigido com o motivo;
  5. "Ver registro original", à vista em cada frase, que abre o Etherscan, e voltar.
- **Corte rápido para a carteira "bloqueio":** "Se a carteira for bloqueada, ela vê quando, o motivo informado, e as tentativas de movimentação que o contrato recusou."
- **Corte rápido para a carteira "Ana: pontos de atenção":** "E quando algo não bate, a página diz: cotas emitidas sem referência de pagamento, cotas vindas de quem não é do fundo. O que não dá para confirmar aparece como não confirmado, nunca como certo."
- **Corte rápido para "Testar as mensagens de erro"**, no fim do extrato, tocando em "Registro público fora do ar": "Se a consulta falhar, ela vê que falhou. Uma falha nunca vira saldo zero."
- **Legenda de apoio:** "✅ o registro garante · 🟡 a gestora informa · ⚠️ não deu para confirmar".

### 4. 1:40–2:15 · Comprovar sem mostrar o extrato
- **Tela:** o fim do extrato da "aportes", o botão "Comprovar meu patrimônio sem mostrar meu extrato", e depois `/pt/verificar`.
- **Fala:**
  > "E a imobiliária? Em vez do extrato, ela pede: pelo menos 60 mil reais. A Maria toca em gerar e devolve um link. A imobiliária vê: confirmado. Não vê a carteira, nem o saldo, nem o histórico."
  - **Caminho mais curto na tela:** "Ver a demonstração guiada", na página inicial: 4 toques do pedido ao "✓ Confirmado".
  - **A data é a da foto mais recente:** com as fotos de 02 a 04/12, quem gravar na quarta ou na quinta vê outra data na tela. Ler a que aparecer.
- **Ações na tela:**
  1. "Gerar pedido" com aluguel e R$ 60.000;
  2. `/pt/provar` com a carteira "aportes" e "Gerar comprovante";
  3. a resposta em `/pt/verificar` com "✓ Confirmado";
  4. o bloco "O que este comprovante não mostra".
- **Na troca de idioma, mostrar o espanhol.** Em inglês, a data já sai por extenso em `/verificar` ("December 1, 2026"), mas ainda sai "12/01/2026", mês/dia, na `/cota`, e no vídeo pode parecer 12 de janeiro.
- **Uma frase só, com a troca de idioma na tela:** "O mesmo serve para a entrada de um financiamento. E, para quem se declara investidor qualificado, o comprovante reforça a declaração: mostra mais de 1 milhão de reais em cotas. Em português, inglês ou espanhol."
  - Conferido em 01/12 no texto consolidado da Resolução CVM 30/2021, art. 12, **inciso II**: "investimentos financeiros em valor superior a R$ 1.000.000,00 [...] e que, adicionalmente, atestem por escrito sua condição de investidor qualificado mediante termo próprio" (https://conteudo.cvm.gov.br/export/sites/cvm/legislacao/resolucoes/anexos/001/resol030consolid.pdf). A revisão do conceito está na Agenda Regulatória de 2026 da CVM, mas ainda não virou regra.
  - Por isso: sempre "mais de" (nunca "ou mais"); "em cotas", porque a regra fala de todos os investimentos financeiros e o comprovante só cobre este fundo; e nunca dizer que o comprovante torna alguém qualificado ou substitui o termo escrito.
- **Legenda de apoio:** "A imobiliária vê o 'sim'. Não vê o extrato."

### 5. 2:15–2:35 · Como isso funciona (os únicos 20 s técnicos)
- **Tela:** "Como isso funciona?" aberto no resultado.
- **Fala:**
  > "Por baixo, é uma prova de conhecimento zero, gerada no aparelho dela, contra uma foto diária publicada na rede. Quem sabe a carteira e o saldo da Maria, mas não o segredo dela, não consegue gerar. E qualquer pessoa pode refazer a foto e conferir."
- **Uma frase opcional**, se sobrar tempo: "Por que não uma carta da gestora? Porque aqui ninguém precisa confiar na assinatura de ninguém: confere direto no registro público."
- **Legenda de apoio:** "Prova de conhecimento zero · gerada no aparelho · auditável".

### 6. 2:35–2:50 · Números e fecho
- **Tela:** um quadro com os números, e depois o nome e o link.
- **Fala:**
  > "`[PENDENTE: x]` de 5 pessoas acima de 50 anos entenderam o extrato; `[PENDENTE: x]` de 5 geraram o comprovante sozinhas. Transparência que o investidor entende, privacidade que ele controla. `[NOME]`, demonstração em rede de teste, com dados fictícios."
- **Legenda fixa no fim:** o link da demo e o do repositório.

## Sugestões do Murilo (15h48), para o Gabriel decidir

- **Cena 4 com o pedido por WhatsApp** (PR 41, na main). Em vez de "Gerar pedido" e "Fazer as duas partes nesta tela", mostrar o caminho real: a imobiliária abre `/pt/pedir`, toca em "Enviar por WhatsApp", e a mensagem chega à Maria. Ela abre o link, toca em "Gerar comprovante" e devolve pelo WhatsApp; a imobiliária vê o "✓ Confirmado". É o que torna a cena crível para quem aluga ou empresta. Conferido na demo: `pedido-de-comprovacao.mjs` 15 de 15. O link de volta tem cerca de 23,7 mil caracteres: testar no WhatsApp de verdade antes de gravar.
- **Uma frase para a Glina, no fecho:** "Quem guarda patrimônio fora do país quer discrição. Aqui, ele prova o que tem sem entregar o extrato, e qualquer um confere no registro público." O cliente da Glina busca proteção patrimonial e sucessão (seção 2.6 do `CLAUDE.md`).
- **Cena 5 na página `/pt/auditar`** (na main desde 01/12, 16 de 16 na demo): "Auditar a foto" mostra a raiz refeita ao lado da do contrato, e "Tentar as quatro" mostra as quatro fraudes barradas, inclusive "sei a carteira e o saldo de outra pessoa". É a frase da fala acontecendo na tela.
- **Auditoria em uma tomada, na cena 5:** `npm run auditar-raiz -w scripts -- 1` terminando em `APROVADA`, 28 de 28 (README, "Audite a foto você mesmo").

## Rascunho de quarta × versão final de quinta

| | Rascunho (quarta, até umas 22h) | Final (quinta) |
| --- | --- | --- |
| Para quê | Ter link no campo do vídeo e garantir o selo "Projeto enviado" cedo | A nota de Apresentação |
| Gravação | Só a tela do notebook, numa tomada, com a fala lida | Tela do celular onde fizer sentido; cada um grava a parte que construiu (seção 5.1) |
| Números pendentes | A frase sai sem eles: corta-se a cena 6 até "sozinhas" | Os números reais do teste com pessoas |
| Legendas | As automáticas do YouTube, revistas | Revistas por inteiro |

## Antes de gravar (checklist)

- [ ] Demo na Vercel, aberta em aba anônima, sem login
- [ ] FICTÍCIO visível na tela, e a fala diz "rede de teste" e "dados fictícios" ao menos uma vez
- [x] A frase do investidor qualificado conferida com o texto da CVM (01/12, art. 12, II)
- [ ] Nenhum número inventado: cada número da fala está na tabela de fatos, com fonte
- [ ] Notificações do sistema desligadas, aba limpa, zoom do navegador em 100% ou 125%
- [ ] Nenhuma palavra técnica até 2:15
- [ ] Duração final abaixo de 3:00
- [ ] YouTube: não listado; abrir o link em aba anônima antes de colar na plataforma
