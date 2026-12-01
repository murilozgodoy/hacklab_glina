# Pré-revisão dos textos em inglês e espanhol (01/12)

Feita por dois agentes, só lendo, antes da revisão humana de quinta (seção 4.9). Já aplicados em 01/12: os erros de sentido e de regra (en: TENTATIVA_COM_BLOQUEIO neutro, conversaoTelaEstrita, variosPedidos "reach" (também em pt e es: "chega ao", "alcanza"), espaço em "US$ {preco}"; es: "más de ese valor", título "en realidad", "ante alguien"; e o real em espanhol com o símbolo R$). O resto abaixo é para quem revisar decidir.

Estrutura certa: chaves e placeholders iguais ao pt, nenhum português sobrando, "certificate" e "prove" sem mistura com "proof", palavras proibidas só em "How does this work?" e /diagnostico, sem promessa nem recomendação, plurais certos.

Principais sugestões:
1. SENTIDO: extrato.atencao.tipo.TENTATIVA_COM_BLOQUEIO "Someone tried to move..." sugere terceiro/golpe; pt é neutro -> "There was an attempt to move your shares while your account was frozen. The network refused it and nothing was moved."
2. verificar.confirmado sem sujeito -> "Confirmed: this person has {comparacao} {valor} in fund shares as of {data}. Reason: {motivo}."
3. (FEITO em 01/12: o campo de valor aceita o formato de cada idioma e as dicas foram ajustadas.)
4. Glossário: "movimentação" sai como "movements" e "transactions" -> só "transactions"; "Points of attention" -> "Things to check"; "manager" x "fund manager" (selo INFORMADO; atualizar a 4.1); "issue certificates" confunde com issuance -> "create"; "Who can act on / Who can change" -> um termo só.
5. "mortgage" estreita "financiamento" -> "financing" (ou manter, se for só imóvel).
6. Consistência de moeda: "US${preco}" sem espaço em conversaoTela x "US$ {preco}" em conversao; "R$ 60,000" x "R$1".
7. Menores: conversaoTelaEstrita "is more than about" -> "means more than about"; E_UM_PEDIDO; aoVivo.redeErrada; naoMostra.variosPedidos "exceed" -> "reach"; "above/over R$ 1 million" -> "more than"; aportes = "monthly deposits"; assunto "Certificate of assets"; rodapé.

Estrutura certa: mesmas chaves do pt, placeholders e plurais iguais, nenhum português sobrando, selos oficiais, "más de R$ 1 millón" certo, "tú" em 100%.

Principais sugestões:
1. explicador.titulo: "¿Qué es mi cuota, al final?" -> "¿Qué es mi cuota, en realidad?" ("al final" = "no fim").
2. Regra única: comprovar = "comprobar"; conferir = "verificar". Hoje "Comprobar … en el registro público" (NoRegistro, links, verificar.registro.titulo) mistura os dois -> "Verificar … en el registro público" / "Verifícalo tú mismo".
3. extrato.comprovar.atalho: "Comprobar este patrimonio a alguien" -> "ante alguien".
4. "red de prueba" (fictício, rodapé, erros): "prueba" está na lista proibida (no sentido de teste). Manter como exceção ou trocar por "red de ensayo". Decisão.
5. "por tu cuenta" (explicador) e "crear una cuenta" (/pedir) chocam com cuenta = carteira -> "tú mismo", "registrarte".
6. pedir.seguro.carteira e o texto do WhatsApp: "conectar ninguna aplicación ni cuenta" -> "ni vincular tu cuenta a ninguna aplicación".
7. "Registro de clientes" (COMPLIANCE e anomalias) choca com "registro público" -> "Control de clientes (compliance)" / "clientes registrados del fondo".
8. comprovante.falha.VALOR_BAIXO_PARA_QUALIFICADO: "más que ese valor" -> "más de ese valor" (seção 7.3).
9. Decalques: "no tiene cómo confirmar" -> "no puede confirmar"; "o quedó faltando" -> "o falta información".
10. pedir.contatoInvalido: número sem "+" ganha o 55 do Brasil (nucleo/src/envio.ts); pedir o código do país com "+".
11. Menores: "a más de unas {cotas}" -> "aproximadamente"; "cuál candado" -> "qué candado"; nomes (María/João/Lúcia) adaptar todos ou nenhum; "Cuota de siempre" -> "Cuota tradicional".
