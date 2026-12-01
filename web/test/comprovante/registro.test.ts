// "Confira você mesmo no registro público" (/verificar): quem recebe o comprovante abre, no explorador,
// a foto gravada no contrato, o preço publicado e o código verificado, e baixa a foto pública. Pedido
// do Gabriel em 01/12: o "Confirmado" dizia "conferido com o registro público" sem levar até ele.
import { describe, expect, it } from "vitest";
import { linksDoRegistro, txDaFotoPublica } from "../../app/[locale]/verificar/registro";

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
