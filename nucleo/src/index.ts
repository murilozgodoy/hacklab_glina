// Núcleo único em TypeScript (seção 5.0 do CLAUDE.md).
// Roda no Node (scripts) e no navegador (site). Sem React.
//
// Módulos previstos, um arquivo cada, com testes primeiro:
//   eventos.ts      lerEventos(cliente, contratos, deBloco, ateBloco, opcoes)
//   movimentos.ts   montarMovimentos(eventos): junta Transfer + Emissao/Resgate, sem repetir
//   saldos.ts       reconstruirSaldos(eventos), compararComBalanceOf(...)
//   anomalias.ts    detectarAnomalias(eventos, saldos, valores, tentativasRecusadas, opcoes)
//   tradutor.ts     traduzir(eventos, { carteira, explorador }) -> FraseTraduzida[]
//   cache.ts        montarCache(entrada) -> Cache (formato do cache.json, seção 6.2)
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
export * from "./fontes-rede";
export * from "./movimentos";
export * from "./saldos";
export * from "./tradutor";
export * from "./anomalias";
export * from "./dias-uteis";
export * from "./cambio";
export * from "./moeda-do-pedido";
export * from "./eventos";
export * from "./cache";
export * from "./indexar";
export * from "./historico-valor";
export * from "./snapshot";
export * from "./cadeados-rede";
export * from "./aprovacao-rede";
export * from "./conferir-cache";
export * from "./tentativas";
export * from "./fraudes";
export * from "./valores-rede";
export * from "./papeis";
export * from "./registro-local";
export * from "./envio";
