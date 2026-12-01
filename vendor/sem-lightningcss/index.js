// Substituto vazio do lightningcss (docs/adr/0018). Os testes não processam CSS; se alguém chamar, o erro diz o porquê.
const recusar = () => {
  throw new Error("lightningcss foi retirado deste projeto por causa da licença (MPL-2.0). Ver docs/adr/0018.");
};
module.exports = { transform: recusar, transformStyleAttribute: recusar, bundle: recusar, bundleAsync: recusar, browserslistToTargets: recusar, Features: {} };
