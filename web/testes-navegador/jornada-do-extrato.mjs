// Jornada de quem chega ao /provar pelo botão do extrato (#carteira=0x...), num navegador sem janela.
// Dono: C (Murilo). Mesmas instruções de ciclo-comprovante.mjs (build com NEXT_PUBLIC_DADOS_DEV=1).
// Desde 02/12 (PR 78), quem chega sem pedido escolhe ali mesmo o motivo e o valor e toca em "Continuar".
// Confere: o botão do extrato leva a carteira no "#"; sem pedido, um toque em "Continuar" abre o pedido
// com a carteira do extrato escolhida; com um pedido já feito neste navegador, um toque o abre; o ciclo
// fecha em "Confirmado" neste mesmo navegador; nenhum pedido de rede leva a carteira.
// É o caminho de um celular só do teste com pessoas (docs/entrega/teste-com-pessoas.md, parte 4, opção 2).
// Com DADOS=rede, roda contra o site lendo os contratos, como a demo publicada (ver dados-do-site.mjs).
import { chromium } from "playwright";
import { dadosDoSite } from "./dados-do-site.mjs";
const BASE = process.env.BASE ?? "http://127.0.0.1:3111";
const dados = await dadosDoSite(BASE);
const ROTULO_A = dados.rotulo("passa-60-mil"), ROTULO_C = dados.rotulo("passa-1-milhao");
const A = dados.exemplos.find((e) => e.rotulo === ROTULO_A), C = dados.exemplos.find((e) => e.rotulo === ROTULO_C);
let falhas = 0, total = 0;
const ok = (n, c, d = "") => { total++; if (!c) falhas++; console.log(`${c ? "ok  " : "FALHOU"} ${n}${d ? ` | ${d}` : ""}`); };
const navegador = await chromium.launch(); const pagina = await (await navegador.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR" })).newPage();
const pedidos = []; pagina.on("request", (r) => pedidos.push(`${r.url()} ${r.postData() ?? ""}`));
const escolhida = async () => { await pagina.locator("input[name=exemplo]").first().waitFor({ timeout: 60000 }); return pagina.locator("input[name=exemplo]:checked").getAttribute("value"); };
const continuar = () => pagina.locator("[data-campo=simular] button", { hasText: "Continuar" });

// 0. O botão do extrato leva a carteira depois do "#", num link comum
await pagina.goto(`${BASE}/pt/cota?carteira=${A.carteira}`);
const destino = await pagina.locator("a", { hasText: /^Comprovar patrimônio$/ }).first().getAttribute("href");
ok("o botão do extrato leva a /provar com a carteira depois do #", destino === `/pt/provar#carteira=${A.carteira.toLowerCase()}`, destino ?? "");

// 1. Chega do extrato com a carteira C e sem nenhum pedido neste navegador
await pagina.goto("about:blank");
await pagina.goto(`${BASE}/pt/provar#carteira=${C.carteira}`);
await continuar().waitFor({ timeout: 60000 });
ok("sem pedidos guardados: não mostra a lista", (await pagina.locator("[data-campo=pedidos-daqui]").count()) === 0);
await pagina.waitForFunction(() => { const b = document.querySelector("[data-campo=simular] button.botao-primario"); return b && !b.disabled; }, null, { timeout: 90000 });
await continuar().click();
await pagina.locator("[data-campo=pedido]").waitFor({ timeout: 90000 });
const pediram = await pagina.locator("[data-campo=pedido] p").first().innerText();
ok("um toque em Continuar abre o pedido que já vem preenchido (aluguel, R$ 60.000)", /pelo menos R\$ 60\.000 em cotas.*Motivo: aluguel/.test(pediram), pediram);
ok("a carteira do extrato continua escolhida", (await escolhida()) === ROTULO_C);

// 2. Chega do extrato com a carteira A; agora há um pedido feito neste navegador
await pagina.goto("about:blank");
await pagina.goto(`${BASE}/pt/provar#carteira=${A.carteira}`);
await pagina.locator("[data-campo=pedidos-daqui]").waitFor({ timeout: 30000 });
const resumo = await pagina.locator("[data-campo=pedidos-daqui] p span").first().innerText();
ok("mostra o pedido feito neste navegador", /pelo menos R\$ 60\.000 em cotas\. Motivo: aluguel\./.test(resumo), resumo);
await pagina.locator("button", { hasText: "Usar este pedido" }).first().click();
await pagina.locator("[data-campo=pedido]").waitFor({ timeout: 60000 });
ok("abriu o pedido com um toque, com a carteira A escolhida", (await escolhida()) === ROTULO_A);
await pagina.locator("button", { hasText: "Gerar comprovante" }).click();
await pagina.locator("[data-campo=comprovante]").waitFor({ timeout: 120000 });
await pagina.locator("[data-campo=duas-partes]").click();
await pagina.waitForURL(/\/pt\/verificar/);
await pagina.locator("[data-campo=resultado]").waitFor({ timeout: 120000 });
ok("do extrato ao confirmado, sem colar nada", (await pagina.locator("[data-campo=resultado]").getAttribute("data-confirmado")) === "sim");

// 3. Privacidade: a carteira só viaja no "#", que não vai a servidor nenhum
const comCarteira = pedidos.filter((u) => !/\/pt\/cota\?carteira=/.test(u) && [A, C].some((e) => u.toLowerCase().includes(e.carteira.toLowerCase().slice(2))));
ok("nenhum pedido de rede leva a carteira, fora o do próprio extrato", comCarteira.length === 0, comCarteira.slice(0, 2).join(" "));
await navegador.close();
console.log(`\n${total - falhas} de ${total}`);
process.exit(falhas === 0 ? 0 : 1);
