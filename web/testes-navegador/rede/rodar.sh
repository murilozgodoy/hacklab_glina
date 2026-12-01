#!/usr/bin/env bash
# Telas /provar e /verificar lendo os TRÊS CONTRATOS DE VERDADE numa rede local. Dono: C (Murilo).
# Sobe um Anvil, publica CotaToken, Cadeados e ValorCota, cria 7 carteiras com cotas e cadeados,
# roda o indexador e o snapshot --publicar (raiz e valor), sobe o site apontando para essa rede e
# clica no ciclo do comprovante num navegador sem janela. No fim, derruba o RPC e confere que a
# tela diz "não foi possível consultar".
#
# Não faz parte do npm test. Precisa de anvil, forge e cast (Foundry) e do Playwright:
#   cd web/testes-navegador && npm install --no-save playwright && npx playwright install chromium-headless-shell
#   ./rede/rodar.sh
# Usa as portas 18551 (Anvil) e 3112 (site). Os dois arquivos que o site precisa em web/public
# (fotos/1.json, fotos/1.cache.json e exemplos.json) são trocados durante o teste e DEVOLVIDOS no fim, como estavam.
# Saídas em SAIDA (pasta temporária).
# A chave usada para publicar é a conta de teste 0 do próprio Anvil, lida do log dele.
set -u
AQUI="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$AQUI/../../.." && pwd)"; W=$RAIZ/web
R="${SAIDA:-$(mktemp -d)}"; echo "saídas em $R"
RPC=http://127.0.0.1:18551; BASE=http://127.0.0.1:3112
limpar() {
  [ -n "$APID" ] && kill $APID 2>/dev/null
  for p in $(ss -ltnp 2>/dev/null | grep ":3112 " | grep -oE "pid=[0-9]+" | cut -d= -f2 | sort -u); do kill $p 2>/dev/null; done
  # Devolve o que já existia em web/public; o que foi criado só para o teste é apagado.
  for arquivo in fotos/1.json fotos/1.cache.json exemplos.json; do
    if [ -f "$R/guardado/$arquivo" ]; then cp "$R/guardado/$arquivo" "$W/public/$arquivo"; else rm -f "$W/public/$arquivo"; fi
  done
}
trap limpar EXIT
mkdir -p "$R/guardado/fotos"
for arquivo in fotos/1.json fotos/1.cache.json exemplos.json; do [ -f "$W/public/$arquivo" ] && cp "$W/public/$arquivo" "$R/guardado/$arquivo"; done
(cd $RAIZ/scripts && ../node_modules/.bin/tsx $AQUI/impressoes.mts > $R/impressoes.json) || { echo "falhou ao calcular os cadeados"; exit 1; }
cd $RAIZ/contracts && forge build >/dev/null 2>&1
anvil --port 18551 > $R/anvil.log 2>&1 & APID=$!
for i in $(seq 1 50); do cast block-number --rpc-url $RPC >/dev/null 2>&1 && break; sleep 0.2; done
KEY0=$(grep -A4 "Private Keys" $R/anvil.log | grep "(0)" | awk '{print $2}')
mapfile -t CONTAS < <(cast rpc eth_accounts --rpc-url $RPC | python3 -c "import sys,json; print('\n'.join(json.load(sys.stdin)))")
A0=${CONTAS[0]}
criar() { forge create $1 --rpc-url $RPC --unlocked --from $A0 --broadcast --constructor-args ${@:2} 2>&1 | grep -i "deployed to" | awk '{print $NF}'; }
TOKEN=$(criar src/CotaToken.sol:CotaToken $A0 $A0 $A0); CAD=$(criar src/Cadeados.sol:Cadeados $A0); VAL=$(criar src/ValorCota.sol:ValorCota $A0)
echo "contratos: token $TOKEN | cadeados $CAD | valor $VAL"
SALDOS=(1500 150 25000 2000 3000 5000 30000)
for i in 1 2 3 4 5 6 7; do
  IMP=$(python3 -c "import json; print(json.load(open('$R/impressoes.json'))[$i-1]['impressao'])")
  cast send $TOKEN "emitir(address,uint256,bytes32)" ${CONTAS[$i]} $((${SALDOS[$i-1]} * 1000000)) 0x$(printf '7f%.0s' $(seq 1 32)) --rpc-url $RPC --unlocked --from $A0 >/dev/null 2>&1
  cast send $CAD "registrar(bytes32)" $IMP --rpc-url $RPC --unlocked --from ${CONTAS[$i]} >/dev/null 2>&1
done
cast rpc evm_mine --rpc-url $RPC >/dev/null; cast rpc evm_mine --rpc-url $RPC >/dev/null
python3 - <<PY
import json
imp = json.load(open("$R/impressoes.json")); contas = """${CONTAS[*]}""".split(); saldos = [1500, 150, 25000]
rot = ["passa-60-mil", "nao-passa", "passa-1-milhao"]
json.dump({"aviso": "TESTE NO ANVIL, FICTICIO", "snapshotId": 1, "exemplos": [
  {"rotulo": rot[i], "carteira": contas[i+1].lower(), "segredo": imp[i]["segredo"], "saldo": str(saldos[i]*1000000)} for i in range(3)]},
  open("$R/exemplos.json", "w"), indent=2)
PY
cd $RAIZ/scripts
export CHAIN_ID=31337 REDE_NOME=Anvil SEPOLIA_RPC_URL=$RPC EXPLORADOR_URL=http://localhost COTA_TOKEN_ADDRESS=$TOKEN CADEADOS_ADDRESS=$CAD VALOR_COTA_ADDRESS=$VAL BLOCO_INICIAL=0 CONFIRMACOES=1
export CACHE_SAIDA=$R/cache.json CACHE_ARQUIVO=$R/cache.json FOTOS_PASTA=$W/public/fotos ENDERECOS_ARQUIVO=$R/x.json TENTATIVAS_ARQUIVO=$R/t.json
../node_modules/.bin/tsx indexador.ts > $R/indexador.txt 2>&1; sed -n 1,2p $R/indexador.txt
ADMIN_PRIVATE_KEY=$KEY0 PRECO_COTA_USD6=10200000 CAMBIO_BRL_POR_USD6=5000000 ../node_modules/.bin/tsx snapshot.ts --publicar > $R/snapshot.txt 2>&1; echo "snapshot saída: $?"; grep -E "^snapshot: foto|ficaram fora|AVISO|valor da foto .* publicado" $R/snapshot.txt | sed -E 's/(transação 0x[0-9a-f]{8})[0-9a-f]+/\1…/'
cp $R/exemplos.json $W/public/exemplos.json
cd $W && NEXT_PUBLIC_CADEADOS_ADDRESS=$CAD NEXT_PUBLIC_VALOR_COTA_ADDRESS=$VAL NEXT_PUBLIC_CHAIN_ID=31337 NEXT_PUBLIC_RPC_URL=$RPC NEXT_PUBLIC_RPC_URL_RESERVA= npx next build > $R/build.txt 2>&1; grep -E "rror|✓ Generating" $R/build.txt | head -3
(npx next start -p 3112 > $R/next.log 2>&1 &); for i in $(seq 1 60); do curl -s -o /dev/null $BASE/pt/verificar && break; sleep 0.5; done
cd $AQUI && BASE=$BASE RPC=$RPC SAIDA=$R EXEMPLOS=$R/exemplos.json IMPRESSOES=$R/impressoes.json node telas-na-rede.mjs; echo "ciclo saída: $?"
kill $APID 2>/dev/null; APID=; sleep 1
cd $AQUI && BASE=$BASE node rpc-fora-do-ar.mjs; echo "fora do ar saída: $?"
