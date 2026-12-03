// A consulta do extrato (/cota) num navegador de verdade (sem janela), no celular e no computador.
// Dono: C (Murilo). Mesmo jeito de rodar dos vizinhos (ver preparar-navegador.sh), mas só contra o
// site lendo a rede de teste (a demo, ou um build com as variáveis NEXT_PUBLIC_ do .env.example):
// as três contas abaixo são as do setup da Sepolia.
// Confere: o campo de endereço fica no alto; tocar numa conta de exemplo só preenche o campo;
// "Ver o extrato" troca o resultado na mesma página, sem recarregar; vindo de "A cota nasce", a
// carteira consultada e a movimentação do passo aparecem em evidência, e trocar de conta mostra a
// emissão da outra; a seta de cada linha fica dentro da linha e centrada; nada vaza para o lado.
import { chromium } from "playwright";
const BASE = process.env.BASE ?? "http://127.0.0.1:3111", S = process.env.SAIDA ?? ".";
const MARIA = "0xb57008298531c3b24c2f747b43eac31e1d0eabcd", JOAO = "0x98a8ba5a8a0dd27617026bd40cf296ec91ef462f", LUCIA = "0xe8b546b5922139d1d9fb29f7464a5169c08bab9e";
const nav = await chromium.launch(); const limpa = (s) => s.replace(/\s+/g, " ").trim();
let falhas = 0; const ok = (n, c, d = "") => { if (!c) falhas++; console.log(`${c ? "ok  " : "FALHOU"} ${n}${d ? ` | ${d}` : ""}`); };
for (const [nome, vp] of [["celular", { width: 390, height: 844 }], ["computador", { width: 1280, height: 900 }]]) {
  console.log(`\n===== ${nome} (${vp.width} px)`);
  const p = await (await nav.newContext({ viewport: vp, deviceScaleFactor: nome === "celular" ? 2 : 1, locale: "pt-BR" })).newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e))); p.on("console", (m) => m.type() === "error" && erros.push(m.text()));
  const origem = () => p.evaluate(() => performance.timeOrigin);
  // 1. página de escolha: campo no alto, sem "Consultar uma carteira"
  await p.goto(`${BASE}/pt/cota`); await p.waitForLoadState("networkidle");
  const y = (sel) => p.evaluate((q) => document.querySelector(q)?.getBoundingClientRect().top ?? null, sel);
  ok("campo de endereço acima das contas de exemplo", (await y("#carteira")) < (await y("[data-conta]")));
  ok("sem o bloco 'Consultar uma carteira'", (await p.locator("main summary", { hasText: "Consultar uma carteira" }).count()) === 0);
  await p.screenshot({ path: `${S}/${nome}-1-escolha.png` });
  const t0 = await origem();
  await p.locator(`[data-conta="${MARIA}"]`).click(); await p.waitForTimeout(300);
  ok("tocar na conta só preenche o campo (a página não muda)", (await p.locator("#carteira").inputValue()) === MARIA && new URL(p.url()).search === "", p.url().replace(BASE, ""));
  await p.locator("[data-acao=consultar]").click();
  await p.locator("[data-campo=pessoa]").waitFor({ timeout: 30000 });
  ok("'Ver o extrato' mostra o resultado na mesma página, sem recarregar", (await origem()) === t0 && new URL(p.url()).searchParams.get("carteira") === MARIA, limpa(await p.locator("[data-campo=pessoa]").innerText()));
  ok("a consulta continua no alto, aberta, com o endereço no campo", (await p.locator("details[data-campo=consulta]").evaluate((d) => d.open)) && (await p.locator("#carteira").inputValue()) === MARIA && (await y("[data-campo=consulta]")) < (await y("[data-campo=pessoa]")));
  await p.screenshot({ path: `${S}/${nome}-2-extrato.png` });
  // 2. vindo de "A cota nasce"
  await p.goto(`${BASE}/pt`); await p.waitForLoadState("networkidle");
  const href = await p.locator("main a", { hasText: "A cota nasce" }).first().getAttribute("href");
  ok("'A cota nasce' abre uma consulta na conta da Maria", href === `/pt/cota?carteira=${MARIA}&passo=nasce`, href);
  await p.locator("main a", { hasText: "A cota nasce" }).first().click(); await p.locator("[data-campo=movimentacao-do-passo]").waitFor({ timeout: 30000 });
  const ordem = [await y("[data-campo=passo]"), await y("[data-campo=consulta]"), await y("[data-campo=pessoa]"), await y("[data-campo=movimentacao-do-passo]"), await y("#titulo-linha")];
  ok("ordem na tela: o passo, a consulta, a carteira consultada, a movimentação em evidência, a lista", ordem.every((v, i) => i === 0 || v > ordem[i - 1]), ordem.map(Math.round).join(" < "));
  const evid = p.locator("[data-campo=movimentacao-do-passo]");
  ok("a movimentação em evidência é a emissão, já aberta", (await evid.locator("details").first().evaluate((d) => d.open)) && /Você recebeu [\d.]+ cotas emitidas/.test(await evid.innerText()), limpa(await evid.innerText()).slice(0, 110));
  await p.screenshot({ path: `${S}/${nome}-3-passo-maria.png`, fullPage: nome === "computador" });
  const t1 = await origem();
  await p.locator(`[data-conta="${JOAO}"]`).click(); await p.waitForTimeout(300);
  ok("trocar de conta: só o campo muda", (await p.locator("#carteira").inputValue()) === JOAO && new URL(p.url()).searchParams.get("carteira") === MARIA);
  await p.locator("[data-acao=consultar]").click();
  await p.waitForFunction((c) => new URL(location.href).searchParams.get("carteira") === c && /João/.test(document.querySelector("[data-campo=pessoa]")?.textContent ?? ""), JOAO, { timeout: 30000 });
  ok("'Ver o extrato': a carteira consultada vira a do João, com a emissão dele, sem recarregar e sem perder o passo",
    (await origem()) === t1 && new URL(p.url()).searchParams.get("passo") === "nasce" && /Você recebeu [\d.]+ cotas emitidas/.test(await evid.innerText()),
    limpa(await p.locator("[data-campo=pessoa]").innerText()) + " | " + limpa(await evid.innerText()).slice(0, 70));
  await p.screenshot({ path: `${S}/${nome}-4-passo-joao.png` });
  await p.goto(`${BASE}/pt/cota?carteira=${LUCIA}&passo=nasce`); await p.waitForLoadState("networkidle");
  ok("conta sem esse tipo de movimentação: o aviso diz isso", /não tem uma movimentação deste tipo/.test(await p.locator("[data-campo=passo]").innerText()));
  // 3. seta
  await p.goto(`${BASE}/pt/cota?carteira=${MARIA}`); await p.waitForLoadState("networkidle");
  const setas = await p.evaluate(() => [...document.querySelectorAll("main [id^=evento-] > details > summary")].map((s) => { const r = s.getBoundingClientRect(), a = s.querySelector("[class*=movSeta]").getBoundingClientRect(); return { dentro: a.right <= r.right + 1 && a.left >= r.left, centro: Math.abs((a.top + a.bottom) / 2 - (r.top + r.bottom) / 2) }; }));
  ok(`seta dentro da linha e centrada na altura, em ${setas.length} de ${setas.length} linhas`, setas.every((x) => x.dentro && x.centro < 3), `maior desvio do centro: ${Math.max(...setas.map((x) => x.centro)).toFixed(1)} px`);
  await p.locator("#titulo-linha").scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, 140));
  await p.locator("main [id^=evento-] > details > summary").nth(2).click(); await p.waitForTimeout(350);
  await p.screenshot({ path: `${S}/${nome}-5-linhas.png` });
  ok("nada vaza para o lado", (await p.evaluate(() => document.documentElement.scrollWidth)) <= vp.width);
  ok("sem erro de página", erros.length === 0, erros.slice(0, 2).join(" | ").slice(0, 200));
  await p.context().close();
}
console.log(falhas === 0 ? "\ntudo certo" : `\n${falhas} falha(s)`);
await nav.close();
process.exit(falhas === 0 ? 0 : 1);
