// Telas /provar e /verificar no modo "rede": lendo os três contratos de verdade num Anvil.
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
const BASE = process.env.BASE, RPC = process.env.RPC, PASTA = process.env.SAIDA;
const exemplos = JSON.parse(readFileSync(process.env.EXEMPLOS, "utf8")).exemplos;
const impressoes = JSON.parse(readFileSync(process.env.IMPRESSOES, "utf8"));
const resultados = [];
const ok = (nome, condicao, detalhe = "") => { resultados.push(!!condicao); console.log(`${condicao ? "ok  " : "FALHOU"} ${nome}${detalhe ? ` | ${detalhe}` : ""}`); };

const navegador = await chromium.launch();
const pagina = await (await navegador.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR" })).newPage();
const pedidos = []; const corpos = []; const erros = [];
pagina.on("request", (r) => { pedidos.push(r.url()); if (r.url().startsWith(RPC) && r.method() === "POST") corpos.push(r.postData() ?? ""); });
pagina.on("pageerror", (e) => erros.push(String(e)));

await pagina.goto(`${BASE}/pt/verificar`);
await pagina.waitForFunction(() => !document.querySelector("button.botao-primario")?.disabled);
await pagina.locator("button", { hasText: "Gerar pedido" }).click();
await pagina.locator("[data-campo=pedido], [data-campo=falha-do-pedido]").first().waitFor({ timeout: 60000 });
ok("pedido criado com o preço lido do contrato ValorCota", (await pagina.locator("[data-campo=pedido]").count()) === 1,
  (await pagina.locator("[data-campo=falha-do-pedido]").count()) ? await pagina.locator("[data-campo=falha-do-pedido]").getAttribute("data-codigo") : await pagina.locator("[data-campo=pedido] p").first().innerText());
const textoTela = await pagina.locator("main").innerText();
ok("sem aviso de dados de desenvolvimento nem de dados não publicados", !/desenvolvimento|ainda não foram publicados/.test(textoTela));

await pagina.locator("[data-campo=duas-partes]").click();
await pagina.waitForURL(/\/pt\/provar/);
await pagina.locator("[data-campo=pedido], [data-campo=falha]").first().waitFor({ timeout: 60000 });
ok("/provar abriu o pedido conferindo contra os contratos", (await pagina.locator("[data-campo=pedido]").count()) === 1,
  (await pagina.locator("[data-campo=falha]").count()) ? await pagina.locator("[data-campo=falha]").getAttribute("data-codigo") : "");
await pagina.locator("input[name=exemplo][value=passa-60-mil]").check();
await pagina.locator("button", { hasText: "Gerar comprovante" }).click();
await pagina.locator("[data-campo=comprovante], [data-campo=situacao], [data-campo=falha]").first().waitFor({ timeout: 180000 });
ok("comprovante gerado a partir da foto publicada pelo snapshot", (await pagina.locator("[data-campo=comprovante]").count()) === 1,
  (await pagina.locator("[data-campo=falha]").count()) ? await pagina.locator("[data-campo=falha]").getAttribute("data-codigo") : await pagina.locator("[data-campo=comprovante] p").last().innerText());

await pagina.locator("[data-campo=duas-partes]").click();
await pagina.waitForURL(/\/pt\/verificar/);
await pagina.locator("[data-campo=resultado]").waitFor({ timeout: 180000 });
const frase = await pagina.locator("[data-campo=resultado] p").first().innerText();
ok("CONFIRMADO, com a raiz lida do contrato Cadeados", (await pagina.locator("[data-campo=resultado]").getAttribute("data-confirmado")) === "sim", frase);
ok("a frase tem valor, data e motivo", /^✓ Confirmado: tem pelo menos R\$ 60\.000 em cotas em \d{2}\/\d{2}\/2026\. Motivo: aluguel\.$/.test(frase), frase);
await pagina.locator("details summary").click();
const itens = await pagina.locator("[data-item]").evaluateAll((l) => l.map((e) => `${e.dataset.item}:${e.dataset.ok}`));
ok("as 5 conferências passaram", itens.length === 5 && itens.every((i) => i.endsWith(":sim")), itens.join(" "));
ok("grupo de anonimato contado na foto de verdade", (await pagina.locator("[data-campo=grupo]").getAttribute("data-tamanho")) === "6", `${await pagina.locator("[data-campo=grupo]").getAttribute("data-tamanho")} cadeados (esperado: 6)`);
await pagina.screenshot({ path: `${PASTA}/rede-confirmado.png`, fullPage: true });

// Carteira com saldo abaixo do pedido
await pagina.goto(`${BASE}/pt/verificar`);
await pagina.waitForFunction(() => !document.querySelector("button.botao-primario")?.disabled);
await pagina.locator("button", { hasText: "Gerar pedido" }).click();
await pagina.locator("[data-campo=pedido]").waitFor({ timeout: 60000 });
await pagina.locator("[data-campo=duas-partes]").click();
await pagina.waitForURL(/\/pt\/provar/);
await pagina.locator("[data-campo=pedido]").waitFor({ timeout: 60000 });
await pagina.locator("input[name=exemplo][value=nao-passa]").check();
await pagina.locator("button", { hasText: "Gerar comprovante" }).click();
await pagina.locator("[data-campo=comprovante], [data-campo=situacao], [data-campo=falha]").first().waitFor({ timeout: 180000 });
ok("saldo abaixo do pedido: nada é gerado", (await pagina.locator("[data-campo=situacao]").getAttribute("data-codigo").catch(() => null)) === "SALDO_INSUFICIENTE");

// Privacidade: o que vai para o RPC e para o site
const sensiveis = [...exemplos.flatMap((e) => [e.carteira, e.segredo]), ...impressoes.map((i) => i.impressao)].map((s) => s.slice(2).toLowerCase());
const noRpc = corpos.join("\n").toLowerCase();
ok("nenhuma chamada ao RPC leva carteira, segredo ou cadeado", !sensiveis.some((s) => noRpc.includes(s)), `${corpos.length} chamadas ao RPC`);
ok("nenhum endereço de página ou arquivo leva carteira, segredo ou cadeado", !pedidos.some((u) => sensiveis.some((s) => u.toLowerCase().includes(s))), `${pedidos.length} pedidos de rede`);
const destinos = [...new Set(pedidos.filter((u) => /^https?:/.test(u)).map((u) => new URL(u).origin))];
ok("a página só fala com o próprio site e com o RPC", destinos.every((d) => d === new URL(BASE).origin || d === new URL(RPC).origin), destinos.join(" "));
const metodos = [...new Set(corpos.flatMap((c) => { try { const j = JSON.parse(c); return (Array.isArray(j) ? j : [j]).map((x) => x.method); } catch { return []; } }))];
console.log("     métodos chamados no RPC:", metodos.join(", "));
ok("sem erro de JavaScript na página", erros.length === 0, erros.slice(0, 2).join(" | "));

await navegador.close();
console.log(`\n${resultados.filter(Boolean).length} de ${resultados.length} conferências passaram`);
process.exit(resultados.every(Boolean) ? 0 : 1);
