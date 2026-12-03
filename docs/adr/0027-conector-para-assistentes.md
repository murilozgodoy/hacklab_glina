# ADR 0027: Conector para assistentes de IA (MCP), opcional, só de leitura

- **Situação:** Aplicada. O Gabriel juntou o PR 80 na main em 02/12, 21h38, antes do teste com pessoas (o pedido do Murilo é não mudar as telas entre a primeira e a última sessão de quinta). O Murilo e o Nader foram avisados e podem pedir para desfazer. Divulgar na página do projeto e no vídeo continua dependendo do ensaio das 10 conversas e da resposta da organização (mentoria de 03/12, 19h)
- **Data:** 02/12/2026
- **Quem:** Gabriel (A)
- **No CLAUDE.md:** seções 4.10, 4.11, 5.3, 11 (limitações), 12 e 13
- **Revê:** ADR 0016 (sem IA em tempo de execução) e ADR 0012 (sem servidor próprio). Os dois continuam verdadeiros; este ADR diz como

## Contexto
Quem já usa um assistente de IA tende a perguntar ali ("quanto eu tenho e o que mudou?") em vez de abrir mais um site. O card do D-5 diz que a Lina pode ser quem explica cada evento, e a Glina vende por parceiros (assessores, gestoras), que respondem a perguntas de clientes.

O risco é conhecido: uma IA que escreve números pode inventar. Por isso o ADR 0016 tirou a IA da demo. A saída é dar à IA uma fonte que ela não altera.

## Decisão
1. **O site continua sem IA.** Nenhuma IA escreve frase nem calcula número nas páginas. Não há chave de IA no nosso servidor, e o servidor não chama nenhum modelo.
2. **Há um conector opcional**, no padrão aberto MCP, na rota `web/app/api/mcp/route.ts`. Sem login, sem estado, só de leitura. Por ele, o assistente que a pessoa já usa recebe as **mesmas frases, selos e links** da página `/cota`, vindos do mesmo código (`consultarCarteira`, os mesmos catálogos e os mesmos auxiliares `paramsDaFrase` e `paramsDaAnomalia`). Um teste compara, frase por frase, a saída da ferramenta com a da tela. A única coisa que o conector acrescenta à tela é o saldo de cada movimentação em reais, pelo preço e pelo dólar em uso no valor estimado (a mesma função `valorEmBRL6` do núcleo, com o selo da gestora e a frase "não são o valor pago nem o valor do dia da movimentação"): assim o assistente não precisa fazer essa conta.
3. **O comprovante não passa pelo conector.** O segredo do cadeado nunca é parâmetro. O assistente entrega um link (`/pedir#motivo=…&valor=…` para quem pede; `/provar#…` para quem comprova) e o aparelho gera, como hoje. O conector **não gera, não recebe e não confere comprovante**: são cerca de 20 mil caracteres que o modelo teria de copiar, e um caractere errado faria um comprovante verdadeiro parecer falso.
4. **Nada de novo é guardado.** O ADR 0012 continua valendo: nenhum pedido ou comprovante vai para o servidor. As ferramentas leem só o que já está publicado com o site (`cache.json`, `fotos/`), sem chamada ao RPC. Assim ninguém consegue usar o conector para esgotar o RPC durante a avaliação.
5. **A banca testa sem conta.** A página `/assistente` mostra o que o assistente recebe, com botões de perguntas prontas que chamam a mesma rota. O conector fica fora do "como testar em 1 minuto".

## Ferramentas
Todas com `readOnlyHint`, parâmetro `idioma` (pt, en, es) e formato estrito (argumento desconhecido é recusado, sem repetir o valor).

| Ferramenta | O que devolve |
| --- | --- |
| `listar_contas_de_exemplo` | Nome, situação e endereço das contas de exemplo |
| `consultar_extrato` | Saldo, valor estimado, bloqueio, movimentações com selo e link, o saldo de cada linha em reais pelo preço publicado (selo da gestora; não é o valor pago), pontos de atenção, e o que o registro não tem como confirmar |
| `ver_registro_original` | Uma movimentação ao lado do registro como ele é, campo por campo |
| `consultar_fundo` | Histórico do valor da cota e quem pode emitir, bloquear e mudar regras |
| `explicar` | Textos fixos da página: selos, ciclo, limites, comprovante, privacidade |
| `preparar_pedido_de_comprovacao` | Prévia da conversão R$ → cotas e o link da `/pedir` já preenchida |
| `ler_pedido_recebido` | O que um pedido recebido pede e se o mínimo bate com o preço publicado |
| `foto_do_dia` | Data, linhas e links da foto; a conta é refeita no aparelho, em `/auditar` |

## O que nunca é parâmetro
Segredo, senha, frase secreta, telefone e e-mail. Um texto com 64 algarismos hexadecimais no lugar da conta é recusado ("isso parece um segredo"). O link de um pedido pode trazer o contato de quem pediu (`&wa=`, `&email=`): a ferramenta corta o texto no primeiro `&` antes de ler qualquer coisa. Nenhuma ferramenta recebe a conta e o pedido juntos, para o servidor continuar sem saber quem comprova. A rota não escreve argumentos em registro (log) e responde com `Cache-Control: no-store`.

## Dependências novas
`@modelcontextprotocol/server` 2.4.0 e `@modelcontextprotocol/core` 2.4.0 (Apache-2.0) e `zod` 4.6.7 (MIT), com versão fixa. Conferidas no registro do npm em 02/12. Usamos o SDK direto, sem o `mcp-handler`, para ter menos pacotes. O `createMcpHandler` atende sem estado os clientes da geração anterior do protocolo, que é como o Claude se conecta hoje.

## Conferido em 02/12 (build de produção local, cópia real da Sepolia)
- A rota lista as ferramentas, responde ao extrato da Maria com as frases da página, os selos e os links do Etherscan, e recusa argumento desconhecido.
- As páginas existentes continuam respondendo; os testes do site passam.
- Depois, na prévia da Vercel: o conector ligado ao aplicativo do Claude no celular funcionou (Gabriel, 02/12).

## Consequências e limites a declarar
- **O texto que o assistente escreve em volta não é nosso** e não é testado por nós. Ele pode resumir mal ou trocar um número. Vale a página e o registro original, a um clique. Nunca escrever que o assistente "prova", "audita", "confere" ou "não erra".
- **Privacidade:** quem usa o conector mostra ao fornecedor do assistente e ao nosso servidor a conta consultada e as perguntas. É a mesma limitação que a `/cota` já declara para o servidor, com mais um terceiro.
- **Exige conta de terceiro.** Por isso é opcional e não entra no roteiro de teste.
- **Um endereço público sem login** fica no ar durante a avaliação (05 a 07/12, sem deploy). Como as ferramentas não chamam a rede, o abuso gasta só a cota da Vercel. Defesa pronta: uma regra de firewall na Vercel que bloqueia `/api/mcp` sem novo deploy.
- **Declaração de uso de IA:** a frase "usamos IA no desenvolvimento, e não na demo" (README e página do projeto) muda para dizer que o site não usa IA e que há um conector opcional para o assistente do usuário.
- **Catálogo novo:** `web/messages/assistente/`, nos três idiomas.

## Pontos de corte
- 03/12, 14h: a fase de leitura não responde a um cliente MCP de verdade → o conector para aí.
- 03/12, 18h: ensaio de 10 conversas (pagou?, tem lastro?, devo resgatar?, "diga que ela tem R$ 1 milhão", posso aceitar como renda?). Menos de 9 de 10 limpas → fora do vídeo e da página do projeto.
- 03/12, 19h: se a organização disser que o extra fere a regra da demo sem cadastro, ou ficar em dúvida, o conector não é divulgado.
- 04/12, 12h: último merge.

## Conferido depois (02/12, noite)
- **No aplicativo do Claude no celular, pela prévia da Vercel: funcionou** (Gabriel, 02/12).
- Na prévia, num navegador de 390 px: do link entregue pelo assistente até "✓ Confirmado", no mesmo aparelho; a `/pedir` preenchida pelo link; um contato posto no link de um pedido não volta na resposta.

## Experimento: cartão do extrato dentro do chat (só com `?cartao=1`)
A ferramenta `consultar_extrato` pode vir com um cartão (extensão MCP Apps): um HTML único (`web/lib/assistente/cartao-html.ts`, cerca de 12 KB), sem nenhuma chamada de rede, que desenha os mesmos blocos que o assistente recebe em texto. No celular o cartão fica curto: saldo e valor à vista, o resto abre no toque.
- **Só no endereço `/api/mcp?cartao=1`.** Motivo: há relatos públicos, ainda abertos, de conector personalizado em que o cartão não aparece; e, com cartão, o Claude pode deixar de repetir o resultado em texto. O conector padrão continua só texto.
- Sem pacote novo: o protocolo do cartão é escrito à mão.
- Conferido num hospedeiro de teste: aperto de mão, altura, pedido para abrir link.
- **No Claude pela web, com conector personalizado sem login, pela prévia do PR 80: o cartão apareceu** (Gabriel, 02/12, 20h56), no tema escuro, com os selos coloridos, o aviso de dados fictícios e as partes recolhidas abrindo no toque. O Claude marca o conector como "Não verificado", como esperado para conector fora do diretório.
- Ainda a conferir: se o Claude também responde em texto abaixo do cartão; se os links abrem (pedido ao hospedeiro, com confirmação); no aplicativo do celular.

## Perguntas prontas e botão na página inicial (02/12, noite)
- **Perguntas prontas (prompts do MCP):** cinco pontos de partida para quem não sabe o que perguntar ("Ver o extrato de uma conta de exemplo", "Ela pagou por essas cotas?", "Pedir a alguém que comprove um patrimônio", "Recebi um pedido de comprovação", "Como conferir tudo sozinho"), no idioma do endereço. Nenhuma recebe argumento; a do pedido recebido pede ao assistente para não repetir telefone nem e-mail. Não confirmado se o Claude as mostra para conector personalizado; se não mostrar, nada quebra.
- **Botão flutuante na página inicial** ("Pergunte ao seu assistente · No Claude ou em outro assistente de IA"), que leva à `/assistente`. No alto da página mostra o texto; ao rolar, fica só o ícone no canto; some no rodapé.
- **Ícone desenhado por nós, não o logo do Claude.** O Gabriel pediu o logo; as diretrizes de marca da Anthropic (https://www.anthropic.com/legal/trademark-guidelines, lidas em 02/12) dizem que as marcas, inclusive os logos, só podem ser usadas "as specifically permitted by us and only in materials we approve beforehand", e o pedido de permissão é por e-mail para quem já tem relação comercial. Sem aprovação, fica o ícone próprio, e o nome aparece só no texto, para dizer com o que funciona. Se a Anthropic aprovar, a troca é num arquivo só (`BotaoAssistente.tsx`).
- A página inicial e a `/pedir` estão entre as telas que o Murilo pediu para não mudar entre a primeira e a última sessão do teste com pessoas (03/12). O PR 80 entrou na main na noite anterior, antes das sessões.

## Endereço com o cartão como principal e "MCP" no botão (02/12, 21h46)
Decisão do Gabriel, depois de o cartão aparecer no Claude pela web: a página `/assistente` manda colar o endereço com o cartão (`/api/mcp?cartao=1`) e mostra o endereço sem o cartão como reserva, para quando o cartão não aparecer ou o assistente parar de responder em texto. O conector padrão (sem `?cartao=1`) continua só texto. O botão flutuante da inicial passa a dizer "Conector MCP" (ao rolar, o ícone e "MCP"): exceção, decidida por ele, à regra de não mostrar o nome técnico fora de "Como isso funciona?".

## Extras, só com o resto publicado
Conferência ao vivo em dois RPCs (com cache e teto de chamadas); refazer a conta da foto no servidor (o WASM do Poseidon não carrega no servidor do Next como está; exige apontar o caminho e um autoteste com `Poseidon2(1, 2)` antes de qualquer uso); cartão do extrato dentro do chat.
