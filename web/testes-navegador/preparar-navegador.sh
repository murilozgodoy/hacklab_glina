#!/usr/bin/env bash
# Monta, numa pasta FORA do repositório, o navegador sem janela que os roteiros desta pasta usam.
# Dono: C (Murilo). Não instala nada no projeto nem no sistema e não precisa de sudo:
# - o Playwright (Apache-2.0) e o chromium-headless-shell ficam na pasta dada;
# - as bibliotecas de sistema que faltarem são baixadas com `apt-get download` e extraídas com
#   `dpkg -x` dentro da pasta (testado no Ubuntu 24.04 do WSL, em 01/12: faltavam libnspr4, libnss3
#   e libasound2t64).
# Pode rodar de novo à vontade: o que já existe é aproveitado.
#
# Uso:  ./preparar-navegador.sh <pasta fora do repositório>
# No fim ele imprime as variáveis e o link que os roteiros precisam.
set -euo pipefail
P="${1:?informe a pasta de trabalho, fora do repositório}"
mkdir -p "$P"
P="$(cd "$P" && pwd)"
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
case "$P/" in "$RAIZ"/*) echo "a pasta precisa ficar fora do repositório ($RAIZ)"; exit 1 ;; esac

cd "$P"
[ -f package.json ] || npm init -y >/dev/null
[ -d node_modules/playwright ] || npm install --no-audit --no-fund playwright >/dev/null
PLAYWRIGHT_BROWSERS_PATH="$P/browsers" npx playwright install chromium-headless-shell

EXE="$(find "$P/browsers" -type f \( -name chrome-headless-shell -o -name headless_shell \) | head -1)"
[ -n "$EXE" ] || { echo "o chromium-headless-shell não foi instalado"; exit 1; }
LIBS="$P/libs/raiz/usr/lib/x86_64-linux-gnu"
faltando() { LD_LIBRARY_PATH="$LIBS" ldd "$EXE" | awk '/not found/ {print $1}' | sort -u; }

if [ -n "$(faltando)" ]; then
  mkdir -p "$P/debs"
  (cd "$P/debs" && for pacote in libnspr4 libnss3 libasound2t64; do ls "$pacote"_*.deb >/dev/null 2>&1 || apt-get download "$pacote" >/dev/null; done)
  mkdir -p "$P/libs/raiz"
  for deb in "$P"/debs/*.deb; do dpkg -x "$deb" "$P/libs/raiz"; done
fi
if [ -n "$(faltando)" ]; then
  echo "ainda faltam bibliotecas: $(faltando | tr '\n' ' ')"
  echo "baixe o pacote de cada uma com apt-get download e extraia com dpkg -x em $P/libs/raiz"
  exit 1
fi

cat <<FIM
navegador pronto: $EXE

Para rodar um roteiro (com o site no ar, por exemplo em http://127.0.0.1:3111):
  ln -s "$P/node_modules" "$RAIZ/web/testes-navegador/node_modules"
  cd "$P" && LD_LIBRARY_PATH="$LIBS" PLAYWRIGHT_BROWSERS_PATH="$P/browsers" \\
    BASE=http://127.0.0.1:3111 SAIDA="$P/capturas" node "$RAIZ/web/testes-navegador/ciclo-comprovante.mjs"
  rm "$RAIZ/web/testes-navegador/node_modules"     # no fim (o nome node_modules é ignorado pelo git)
Defina sempre o SAIDA: sem ele, as capturas de tela vão para a pasta de onde o comando rodou.
FIM
