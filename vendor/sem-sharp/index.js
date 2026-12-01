// Substituto vazio do sharp (docs/adr/0018). Se alguém chamar, o erro diz o porquê.
module.exports = function semSharp() {
  throw new Error("sharp foi retirado deste projeto por causa da licença da libvips (LGPL). Ver docs/adr/0018.");
};
