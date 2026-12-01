// "Confira você mesmo no registro público" (/verificar): quem recebe o comprovante abre, no explorador,
// a foto gravada no contrato, o preço publicado e o código verificado, e baixa a foto pública. Pedido
// do Gabriel em 01/12: o "Confirmado" dizia "conferido com o registro público" sem levar até ele.
import { describe, expect, it } from "vitest";
import { linkDeProva, linkDoCodigo, linksDaTela, linksDoRegistro, txDaFotoPublica } from "../../app/[locale]/verificar/registro";

const CADEADOS = "0x76e7269f982f2a831fd6edaeab3e512d6bc24a71";
const VALOR_COTA = "0x368afce9cc7bfbd7f19acc38fa58b610cc4fd004";
const base = { origem: "rede" as const, chainId: "11155111", explorador: "https://sepolia.etherscan.io", cadeados: CADEADOS, valorCota: VALOR_COTA, snapshotId: 1 };

describe("linksDoRegistro", () => {
  it("na Sepolia: a foto e o preço na lista de eventos, o código verificado e o arquivo da foto", () => {
    expect(linksDoRegistro(base)).toEqual({
      foto: `https://sepolia.etherscan.io/address/${CADEADOS}#events`,
      preco: `https://sepolia.etherscan.io/address/${VALOR_COTA}#events`,
      codigo: `https://sepolia.etherscan.io/address/${CADEADOS}#code`,
      arquivoDaFoto: "/fotos/1.json",
    });
  });

  it("com o hash da transação da foto, o link cai direto nela", () => {
    const hash = `0x${"35".repeat(32)}`;
    expect(linksDoRegistro({ ...base, txDaFoto: hash })?.foto).toBe(`https://sepolia.etherscan.io/tx/${hash}`);
    // hash malformado não vira link: fica a lista de eventos
    expect(linksDoRegistro({ ...base, txDaFoto: "0x1234" })?.foto).toBe(`https://sepolia.etherscan.io/address/${CADEADOS}#events`);
  });

  it("sem NEXT_PUBLIC_EXPLORADOR_URL, usa o explorador da rede pelo chainId; barra no fim não duplica", () => {
    expect(linksDoRegistro({ ...base, explorador: undefined })?.codigo).toBe(`https://sepolia.etherscan.io/address/${CADEADOS}#code`);
    expect(linksDoRegistro({ ...base, explorador: "https://sepolia.etherscan.io/" })?.preco).toBe(`https://sepolia.etherscan.io/address/${VALOR_COTA}#events`);
    expect(linksDoRegistro({ ...base, chainId: "84532", explorador: undefined })?.foto).toBe(`https://sepolia.basescan.org/address/${CADEADOS}#events`);
  });

  it("dados de desenvolvimento (fictícios, sem contrato de verdade) não ganham link", () => {
    expect(linksDoRegistro({ ...base, origem: "desenvolvimento" })).toBeNull();
  });

  it("sem endereço válido, sem foto, ou com explorador que não é https e rede desconhecida: nenhum link", () => {
    expect(linksDoRegistro({ ...base, cadeados: undefined })).toBeNull();
    expect(linksDoRegistro({ ...base, valorCota: "0x123" })).toBeNull();
    expect(linksDoRegistro({ ...base, snapshotId: null })).toBeNull();
    expect(linksDoRegistro({ ...base, snapshotId: 0 })).toBeNull();
    expect(linksDoRegistro({ ...base, explorador: "javascript:alert(1)", chainId: "31337" })).toBeNull();
    expect(linksDoRegistro({ ...base, explorador: "http://localhost", chainId: "31337" })).toBeNull();
  });

  it("explorador que não é https é ignorado e cai no da rede, quando a rede é conhecida", () => {
    expect(linksDoRegistro({ ...base, explorador: "javascript:alert(1)" })?.foto).toBe(`https://sepolia.etherscan.io/address/${CADEADOS}#events`);
  });
});

describe("txDaFotoPublica", () => {
  it("lê o txRaiz da foto pública, só se for um hash de transação", () => {
    const hash = `0x${"ab".repeat(32)}`;
    expect(txDaFotoPublica({ snapshotId: 1, txRaiz: hash })).toBe(hash);
    for (const foto of [{ snapshotId: 1 }, { txRaiz: "0x12" }, { txRaiz: 42 }, { txRaiz: `${hash} ` }, null, "texto", []]) {
      expect(txDaFotoPublica(foto)).toBeUndefined();
    }
  });
});

// Pedido do Gabriel (01/12): toda informação mostrada leva à sua comprovação. As telas /provar e
// /verificar montam os links a partir das variáveis públicas do build; a página inicial, a partir do
// cache que ela já lê. Com dados de desenvolvimento (fictícios), nenhum link vai ao explorador.
describe("linksDaTela (variáveis públicas do build)", () => {
  const ambiente = {
    NEXT_PUBLIC_CHAIN_ID: "11155111",
    NEXT_PUBLIC_EXPLORADOR_URL: "https://sepolia.etherscan.io",
    NEXT_PUBLIC_CADEADOS_ADDRESS: CADEADOS,
    NEXT_PUBLIC_VALOR_COTA_ADDRESS: VALOR_COTA,
  };

  it("com as variáveis da Sepolia: os mesmos links de linksDoRegistro", () => {
    const hash = `0x${"12".repeat(32)}`;
    expect(linksDaTela("rede", 2, hash, ambiente)).toEqual({
      foto: `https://sepolia.etherscan.io/tx/${hash}`,
      preco: `https://sepolia.etherscan.io/address/${VALOR_COTA}#events`,
      codigo: `https://sepolia.etherscan.io/address/${CADEADOS}#code`,
      arquivoDaFoto: "/fotos/2.json",
    });
  });

  it("dados de desenvolvimento, origem desconhecida, sem foto ou sem endereço: nenhum link", () => {
    expect(linksDaTela("desenvolvimento", 1, undefined, ambiente)).toBeNull();
    expect(linksDaTela(null, 1, undefined, ambiente)).toBeNull();
    expect(linksDaTela("rede", undefined, undefined, ambiente)).toBeNull();
    expect(linksDaTela("rede", 1, undefined, { ...ambiente, NEXT_PUBLIC_VALOR_COTA_ADDRESS: undefined })).toBeNull();
    expect(linksDaTela("rede", 1, undefined, { ...ambiente, NEXT_PUBLIC_CADEADOS_ADDRESS: "" })).toBeNull();
  });

  it("rede desconhecida e sem explorador https: nenhum link", () => {
    expect(linksDaTela("rede", 1, undefined, { ...ambiente, NEXT_PUBLIC_CHAIN_ID: "31337", NEXT_PUBLIC_EXPLORADOR_URL: undefined })).toBeNull();
    expect(linksDaTela("rede", 1, undefined, { ...ambiente, NEXT_PUBLIC_CHAIN_ID: "1", NEXT_PUBLIC_EXPLORADOR_URL: "http://inseguro.example" })).toBeNull();
  });
});

describe("linkDoCodigo (código verificado do contrato, na página inicial)", () => {
  const COTA = "0x2b5e4cc4fa6e0a5d70fa3a4bd36ab3c4e2de6a11";
  const entrada = { desenvolvimento: false, explorador: "https://sepolia.etherscan.io", chainId: 11155111, contrato: COTA };

  it("na Sepolia: a aba do código do contrato, em minúsculas", () => {
    expect(linkDoCodigo(entrada)).toBe(`https://sepolia.etherscan.io/address/${COTA}#code`);
    expect(linkDoCodigo({ ...entrada, contrato: COTA.toUpperCase().replace("0X", "0x") })).toBe(`https://sepolia.etherscan.io/address/${COTA}#code`);
    expect(linkDoCodigo({ ...entrada, explorador: "https://sepolia.etherscan.io/" })).toBe(`https://sepolia.etherscan.io/address/${COTA}#code`);
  });

  it("dados de desenvolvimento (contrato fictício): nenhum link", () => {
    expect(linkDoCodigo({ ...entrada, desenvolvimento: true })).toBeNull();
  });

  it("sem endereço válido, ou rede local sem explorador: nenhum link", () => {
    expect(linkDoCodigo({ ...entrada, contrato: undefined })).toBeNull();
    expect(linkDoCodigo({ ...entrada, contrato: "0x12" })).toBeNull();
    expect(linkDoCodigo({ ...entrada, explorador: "", chainId: 31337 })).toBeNull();
    expect(linkDoCodigo({ ...entrada, explorador: "javascript:alert(1)", chainId: 31337 })).toBeNull();
  });

  it("explorador vazio numa rede conhecida: o explorador da rede", () => {
    expect(linkDoCodigo({ ...entrada, explorador: "" })).toBe(`https://sepolia.etherscan.io/address/${COTA}#code`);
  });
});

describe("linkDeProva (o 'ver registro original' de cada passo da página inicial)", () => {
  const tx = `https://sepolia.etherscan.io/tx/0x${"ab".repeat(32)}`;
  it("só https, e nunca com dados de desenvolvimento", () => {
    expect(linkDeProva(tx, false)).toBe(tx);
    expect(linkDeProva(tx, true)).toBeNull();
    expect(linkDeProva("", false)).toBeNull();
    expect(linkDeProva(undefined, false)).toBeNull();
    expect(linkDeProva("http://sepolia.etherscan.io/tx/0x1", false)).toBeNull();
    expect(linkDeProva("javascript:alert(1)", false)).toBeNull();
  });
});

describe("cotasInteirasParaCima (conversão na tela principal do pedido)", () => {
  it("arredonda para a cota inteira de cima, sem perder o exato", async () => {
    const { cotasInteirasParaCima } = await import("../../lib/formatos");
    expect(cotasInteirasParaCima(1_176_470_589n)).toBe(1_177_000_000n);
    expect(cotasInteirasParaCima(1_177_000_000n)).toBe(1_177_000_000n);
    expect(cotasInteirasParaCima(1n)).toBe(1_000_000n);
    expect(cotasInteirasParaCima(0n)).toBe(0n);
  });
});
