// Com o RPC fora do ar: a tela diz que não conseguiu consultar, em vez de dizer que não há dados.
import { chromium } from "playwright";
const navegador = await chromium.launch(); const pagina = await navegador.newPage();
await pagina.goto(`${process.env.BASE}/pt/verificar`);
await pagina.waitForFunction(() => !document.querySelector("button.botao-primario")?.disabled);
await pagina.locator("button", { hasText: "Gerar pedido" }).click();
await pagina.locator("[data-campo=falha-do-pedido]").waitFor({ timeout: 90000 });
const codigo = await pagina.locator("[data-campo=falha-do-pedido]").getAttribute("data-codigo");
console.log(`${codigo === "FONTE_INDISPONIVEL" ? "ok  " : "FALHOU"} RPC fora do ar: a tela avisa que não conseguiu consultar | ${codigo}: ${await pagina.locator("[data-campo=falha-do-pedido]").innerText()}`);
await navegador.close();
process.exit(codigo === "FONTE_INDISPONIVEL" ? 0 : 1);
