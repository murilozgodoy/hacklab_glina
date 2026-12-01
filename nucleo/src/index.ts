// Núcleo único em TypeScript (seção 5.0 do CLAUDE.md).
// Roda no Node (scripts) e no navegador (site). Sem React.
//
// Módulos previstos, um arquivo cada, com testes primeiro:
//   eventos.ts      lerEventos(rpc, contratos, deBloco, ateBloco)
//   saldos.ts       reconstruirSaldos(eventos), compararComBalanceOf(...)
//   anomalias.ts    detectarAnomalias(eventos, saldos, valores, tentativasRecusadas)
//   tradutor.ts     traduzir(evento) -> FraseTraduzida
//   arvore.ts       folha, montarArvore, caminho, raiz (Poseidon2 do bb.js)
//   conversao.ts    converterBRLparaCotas(...)

export * from "./tipos";
export * from "./constantes";
export * from "./poseidon";
export * from "./comprovante";
export * from "./conversao";
export * from "./foto";
export * from "./pedido";
export * from "./conferencia";
