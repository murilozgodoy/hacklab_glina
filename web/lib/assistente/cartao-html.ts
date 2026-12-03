// O cartão do extrato dentro do chat (extensão "MCP Apps"): um HTML único, sem nenhuma chamada de
// rede, que recebe do hospedeiro o resultado da ferramenta e desenha os mesmos blocos (frase, selo,
// link) que o assistente recebe em texto. Protocolo escrito à mão (JSON-RPC por postMessage), sem
// pacote novo. Texto sempre por textContent, nunca innerHTML: há texto escrito pela gestora.
// EXPERIMENTO (ADR 0027): só é servido em /api/mcp?cartao=1.
//
// String.raw: as barras invertidas do JavaScript de dentro do HTML ficam como estão.
export const HTML_DO_CARTAO = String.raw`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Extrato</title>
<style>
  /* Arquivo único: nenhum script, estilo, fonte ou imagem de fora. Cores e fontes vêm das
     variáveis do hospedeiro (hostContext.styles.variables); cada uma tem valor de reserva. */
  html, body { margin: 0; background: transparent; }
  body {
    padding: 12px;
    font-family: var(--font-sans, system-ui, sans-serif);
    font-size: var(--font-text-md-size, 16px);
    line-height: var(--font-text-md-line-height, 1.4);
    color: var(--color-text-primary, light-dark(#141413, #faf9f5));
    overflow-wrap: anywhere;
  }
  h2 { margin: 16px 0 6px; font-size: var(--font-heading-sm-size, 14px); font-weight: var(--font-weight-semibold, 600);
       color: var(--color-text-secondary, light-dark(#3d3d3a, #c2c0b6)); }
  section:first-child h2 { margin-top: 0; }
  .item { padding: 8px 0; border-top: 1px solid var(--color-border-tertiary, light-dark(#1f1e1d26, #dedcd126)); }
  section > .item:first-of-type { border-top: 0; }
  .cab { display: flex; align-items: flex-start; }
  .corpo { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; min-width: 0; }
  .item > summary { min-height: 0; padding: 2px 0; font: inherit; color: inherit; cursor: pointer; }
  .item > summary::before { flex: none; }
  .principal { font-size: var(--font-heading-md-size, 20px); font-weight: var(--font-weight-semibold, 600); }
  .sub { margin: 6px 0 0 12px; }
  .sub .item { padding: 4px 0; border-top: 0; font-size: var(--font-text-sm-size, 14px); }
  .bruto { font-family: var(--font-mono, ui-monospace, monospace); font-size: var(--font-text-xs-size, 12px); }
  .selo { display: inline-block; padding: 2px 8px; border-radius: var(--border-radius-full, 9999px);
          font-size: var(--font-text-xs-size, 12px); border: 1px solid transparent; }
  .selo.COMPROVADO { background: var(--color-background-success, light-dark(#e9f1dc, #1b4614));
                     color: var(--color-text-success, light-dark(#265b19, #7ab948)); border-color: var(--color-border-success, #437426); }
  .selo.INFORMADO { background: var(--color-background-warning, light-dark(#f6eedf, #483a0f));
                    color: var(--color-text-warning, light-dark(#5a4815, #d1a041)); border-color: var(--color-border-warning, #805c1f); }
  .selo.NAO_CONFIRMADO { background: var(--color-background-danger, light-dark(#f7ecec, #602a28));
                         color: var(--color-text-danger, light-dark(#7f2c28, #ee8884)); border-color: var(--color-border-danger, #a73d39); }
  .links { margin-top: 4px; display: flex; flex-wrap: wrap; gap: 4px 16px; }
  /* Alvo de toque de 44px no celular (diretriz do Claude). */
  a { color: var(--color-text-info, light-dark(#3266ad, #80aadd)); display: inline-flex; align-items: center; min-height: 44px; }
  #espera { height: 72px; border-radius: var(--border-radius-md, 8px);
            background: var(--color-background-secondary, light-dark(#f5f4ed, #262624)); }
  .nota { margin: 0 0 8px; font-size: var(--font-text-xs-size, 12px); color: var(--color-text-secondary, light-dark(#3d3d3a, #c2c0b6)); }
  details { border-top: 1px solid var(--color-border-tertiary, light-dark(#1f1e1d26, #dedcd126)); }
  summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; font-size: var(--font-heading-sm-size, 14px);
            font-weight: var(--font-weight-semibold, 600); color: var(--color-text-secondary, light-dark(#3d3d3a, #c2c0b6)); }
  summary::before { content: "+"; display: inline-block; width: 1.2em; }
  details[open] > summary::before { content: "\2212"; }
  summary::-webkit-details-marker { display: none; }
  details > .item:first-of-type { border-top: 0; }
  [hidden] { display: none !important; }
</style>
</head>
<body>
<main id="raiz"><div id="espera" aria-hidden="true"></div></main>
<script>
(function () {
  "use strict";
  var hospedeiro = window.parent;
  var raiz = document.getElementById("raiz");
  var proximoId = 1, pendentes = {}, podeAbrirLinks = false, avisouPronto = false;

  // ---- JSON-RPC 2.0 por postMessage (especificação MCP Apps 2026-01-26) ----
  function enviar(msg) { hospedeiro.postMessage(msg, "*"); }
  function pedir(metodo, params) {
    var id = proximoId++;
    return new Promise(function (ok, falha) {
      pendentes[id] = { ok: ok, falha: falha };
      enviar({ jsonrpc: "2.0", id: id, method: metodo, params: params });
    });
  }
  function avisar(metodo, params) { enviar({ jsonrpc: "2.0", method: metodo, params: params || {} }); }

  window.addEventListener("message", function (ev) {
    if (ev.source !== hospedeiro) return;               // só o hospedeiro fala com o cartão
    var m = ev.data;
    if (!m || m.jsonrpc !== "2.0") return;
    if (typeof m.method !== "string") {                 // resposta a um pedido nosso
      var p = pendentes[m.id];
      if (!p) return;
      delete pendentes[m.id];
      if (m.error) p.falha(new Error(String(m.error.message || "erro"))); else p.ok(m.result || {});
      return;
    }
    if (m.id !== undefined && m.id !== null) {          // pedido do hospedeiro para o cartão
      if (m.method === "ping" || m.method === "ui/resource-teardown") enviar({ jsonrpc: "2.0", id: m.id, result: {} });
      else enviar({ jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "Method not found" } });
      return;
    }
    if (m.method === "ui/notifications/tool-result") desenhar(m.params || {});
    else if (m.method === "ui/notifications/host-context-changed") aplicarContexto(m.params || {});
    // tool-input, tool-input-partial e tool-cancelled: o cartão não precisa deles.
  });

  // ---- Tema, cores e fontes do hospedeiro ----
  function aplicarContexto(ctx) {
    var el = document.documentElement;
    if (ctx.theme === "light" || ctx.theme === "dark") { el.setAttribute("data-theme", ctx.theme); el.style.colorScheme = ctx.theme; }
    var v = ctx.styles && ctx.styles.variables;
    if (v) for (var k in v) if (k.indexOf("--") === 0 && typeof v[k] === "string") el.style.setProperty(k, v[k]);
    if (typeof ctx.locale === "string") el.lang = ctx.locale;
    var s = ctx.safeAreaInsets;
    if (s) document.body.style.padding = [s.top, s.right, s.bottom, s.left].map(function (n) { return (Number(n) || 0) + 12 + "px"; }).join(" ");
    // styles.css.fonts (fonte do Claude) fica de fora de propósito: carregá-la é uma chamada de rede.
  }

  // ---- Desenho: só createElement e textContent (nunca HTML montado a partir de texto: há texto que vem de terceiros) ----
  function no(tag, classe, texto) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = String(texto);
    return e;
  }
  function linkSeguro(l) {
    var u;
    try { u = new URL(String(l && l.href)); } catch (_) { return null; }
    if (u.protocol !== "https:") return null;
    var a = no("a", "", (l && l.rotulo) || u.hostname);
    a.href = u.href; a.target = "_blank"; a.rel = "noopener noreferrer";
    a.addEventListener("click", function (ev) {
      if (!podeAbrirLinks) return;                      // fora de um hospedeiro: link comum
      ev.preventDefault();
      pedir("ui/open-link", { url: u.href }).catch(function () {});   // o Claude mostra a confirmação
    });
    return a;
  }
  // Um item: o texto e o selo ficam à vista; os links e os detalhes abrem no toque (cartão curto no celular).
  function desenharItem(item, destaque) {
    var links = ((item && item.links) || []).map(linkSeguro).filter(Boolean);
    var sub = (item && item.sub) || [];
    var temMais = links.length > 0 || sub.length > 0;
    var d = no(temMais ? "details" : "div", "item" + (item && item.bruto ? " bruto" : ""));
    var cab = no(temMais ? "summary" : "div", "cab");
    var corpo = no("span", "corpo");                      // texto e selo juntos, ao lado do sinal de abrir
    corpo.appendChild(no("span", destaque ? "principal" : "", (item && item.texto) || ""));
    if (item && item.seloTexto) {
      var classe = ["COMPROVADO", "INFORMADO", "NAO_CONFIRMADO"].indexOf(item.selo) >= 0 ? " " + item.selo : "";
      corpo.appendChild(no("span", "selo" + classe, item.seloTexto));
    }
    cab.appendChild(corpo);
    d.appendChild(cab);
    if (temMais) d.addEventListener("toggle", medir);
    if (links.length) { var caixa = no("div", "links"); links.forEach(function (a) { caixa.appendChild(a); }); d.appendChild(caixa); }
    if (sub.length) {
      var caixaSub = no("div", "sub"); sub.forEach(function (x) { caixaSub.appendChild(desenharItem(x, false)); }); d.appendChild(caixaSub);
    }
    return d;
  }
  function desenhar(resultado) {
    var blocos = resultado.structuredContent && resultado.structuredContent.blocos;
    raiz.textContent = "";
    if (Array.isArray(blocos) && blocos.length) {
      // No celular o hospedeiro corta cartão alto: à vista ficam o saldo, o valor, o bloqueio
      // e qualquer aviso de erro; os outros blocos viram uma linha com o título, que abre no toque.
      var A_VISTA = { saldo: 1, valor: 1, bloqueio: 1, erro: 1, semEventos: 1 };
      var EM_DESTAQUE = { saldo: 1, valor: 1 };               // o número grande: quanto a pessoa tem
      blocos.forEach(function (b) {
        var itens = (b && b.itens) || [];
        if (b && b.id === "aviso") {                        // só o aviso de dados fictícios; o resto do bloco é para o assistente
          if (itens[0]) raiz.appendChild(no("p", "nota", itens[0].texto || ""));
          return;
        }
        var caixa;
        if (!b || !b.titulo || A_VISTA[b.id]) {
          caixa = no("section");
          if (b && b.titulo) caixa.appendChild(no("h2", "", b.titulo));
        } else {
          caixa = no("details");
          caixa.appendChild(no("summary", "", b.titulo));
          caixa.addEventListener("toggle", medir);
        }
        itens.forEach(function (i, n) { caixa.appendChild(desenharItem(i, !!(b && EM_DESTAQUE[b.id]) && n === 0)); });
        raiz.appendChild(caixa);
      });
    } else {                                            // sem dados estruturados: mostra o texto da ferramenta
      var texto = (resultado.content || []).filter(function (c) { return c && c.type === "text"; }).map(function (c) { return c.text; }).join("\n");
      var pre = no("div", "item", texto); pre.style.whiteSpace = "pre-wrap"; raiz.appendChild(pre);
    }
    medir();
  }

  // ---- Altura: avisa o hospedeiro sempre que o conteúdo muda (o mesmo cálculo do SDK oficial) ----
  var ultimaLargura = 0, ultimaAltura = 0, agendado = false;
  function medir() {
    if (agendado || !avisouPronto) return;
    agendado = true;
    requestAnimationFrame(function () {
      agendado = false;
      var el = document.documentElement, antes = el.style.height;
      el.style.height = "max-content";
      var altura = Math.ceil(el.getBoundingClientRect().height);
      el.style.height = antes;
      var largura = Math.ceil(window.innerWidth);
      if (altura === ultimaAltura && largura === ultimaLargura) return;
      ultimaAltura = altura; ultimaLargura = largura;
      avisar("ui/notifications/size-changed", { width: largura, height: altura });
    });
  }
  if (typeof ResizeObserver === "function") {
    var ro = new ResizeObserver(medir);
    ro.observe(document.documentElement); ro.observe(document.body);
  }

  // ---- Aperto de mão: ui/initialize -> resposta -> ui/notifications/initialized ----
  function pronto() {
    if (avisouPronto) return;
    avisouPronto = true;
    avisar("ui/notifications/initialized");
    medir();
  }
  pedir("ui/initialize", {
    appInfo: { name: "cartao-do-extrato", version: "1.0.0" },
    appCapabilities: { availableDisplayModes: ["inline"] },   // sem botão de expandir no Claude
    protocolVersion: "2026-01-26"
  }).then(function (r) {
    podeAbrirLinks = !!(r.hostCapabilities && r.hostCapabilities.openLinks);
    aplicarContexto(r.hostContext || {});
  }).catch(function () {}).then(pronto);
  // Reserva: o Claude mantém o iframe escondido até receber "initialized". Se a resposta não vier, avisa mesmo assim.
  setTimeout(pronto, 3000);
})();
</script>
</body>
</html>
`;
