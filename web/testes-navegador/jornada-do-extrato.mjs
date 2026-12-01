// Jornada de quem chega ao /provar pelo botão do extrato (#carteira=0x...), num navegador sem janela.
// Dono: C (Murilo). Mesmas instruções de ciclo-comprovante.mjs (build com NEXT_PUBLIC_DADOS_DEV=1).
// Confere: sem pedido, a tela leva a criar um e a carteira do extrato continua escolhida na volta;
// com um pedido já feito neste navegador, um toque abre o pedido; nenhum pedido de rede leva a carteira.
// Com DADOS=rede, roda contra o site lendo os contratos, como a demo publicada (ver dados-do-site.mjs).
import { chromium } from "playwright";
import { dadosDoSite } from "./dados-do-site.mjs";
const BASE = process.env.BASE ?? "http://127.0.0.1:3111";
const dados = await dadosDoSite(BASE);
const ROTULO_A = dados.rotulo("passa-60-mil"), ROTULO_C = dados.rotulo("passa-1-milhao");
const A = dados.exemplos.find((e) => e.rotulo === ROTULO_A), C = dados.exemplos.find((e) => e.rotulo === ROTULO_C);
let falhas = 0; const ok = (n, c, d = "") => { if (!c) falhas++; console.log(`${c ? "ok  " : "FALHOU"} ${n}${d ? ` | ${d}` : ""}`); };
const navegador = await chromium.launch(); const pagina = await (await navegador.newContext({ viewport: { width: 390, height: 844 } })).newPage();
const pedidos = []; pagina.on("request", (r) => pedidos.push(`${r.url()} ${r.postData() ?? ""}`));
// 1. Chega do extrato com a carteira C e sem nenhum pedido neste navegador
await pagina.goto(`${BASE}/pt/provar#carteira=${C.carteira}`);
await pagina.locator("#pedido").waitFor();
ok("sem pedidos guardados: não mostra a lista", (await pagina.locator("[data-campo=pedidos-daqui]").count()) === 0);
await pagina.locator("a", { hasText: "Crie um para testar" }).click();
await pagina.waitForURL(/\/pt\/verificar/);
await pagina.waitForFunction(() => !document.querySelector("button.botao-primario")?.disabled);
await pagina.locator("button", { hasText: "Gerar pedido" }).click();
await pagina.locator("[data-campo=duas-partes]").click();
await pagina.waitForURL(/\/pt\/provar/);
await pagina.locator("[data-campo=pedido]").waitFor({ timeout: 60000 });
ok("voltou com o pedido e a carteira do extrato continua escolhida", (await pagina.locator("input[name=exemplo]:checked").getAttribute("value")) === ROTULO_C);
// 2. Chega do extrato com a carteira A; agora há um pedido feito neste navegador
await pagina.goto("about:blank");
await pagina.goto(`${BASE}/pt/provar#carteira=${A.carteira}`);
await pagina.locator("[data-campo=pedidos-daqui]").waitFor({ timeout: 30000 });
const resumo = await pagina.locator("[data-campo=pedidos-daqui] p span").first().innerText();
ok("mostra o pedido feito neste navegador", /pelo menos R\$ 60\.000 em cotas\. Motivo: aluguel\./.test(resumo), resumo);
await pagina.locator("button", { hasText: "Usar este pedido" }).first().click();
await pagina.locator("[data-campo=pedido]").waitFor({ timeout: 60000 });
ok("abriu o pedido com um toque, com a carteira A escolhida", (await pagina.locator("input[name=exemplo]:checked").getAttribute("value")) === ROTULO_A);
await pagina.locator("button", { hasText: "Gerar comprovante" }).click();
await pagina.locator("[data-campo=comprovante]").waitFor({ timeout: 120000 });
await pagina.locator("[data-campo=duas-partes]").click();
await pagina.waitForURL(/\/pt\/verificar/);
await pagina.locator("[data-campo=resultado]").waitFor({ timeout: 120000 });
ok("do extrato ao confirmado sem colar nada", (await pagina.locator("[data-campo=resultado]").getAttribute("data-confirmado")) === "sim", await pagina.locator("[data-campo=resultado] p").first().innerText());
const sens = [A.carteira, C.carteira].map((c) => c.slice(2).toLowerCase());
ok("nenhum pedido de rede levou a carteira", !pedidos.some((u) => sens.some((s) => u.toLowerCase().includes(s))), `${pedidos.length} pedidos`);
await navegador.close(); process.exit(falhas ? 1 : 0);
