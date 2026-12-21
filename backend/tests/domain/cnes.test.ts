import { describe, expect, it } from "vitest";
import { dropMisplaced, mapCnesRow, parseCsvLine, prettyName, type CnesRow, type FacilityInput } from "../../src/domain/cnes.js";

const cities = (code: string) => ({ "330490": "São Gonçalo", "330270": "Maricá" })[code] ?? "";

/** Linha do arquivo nacional do CNES, já separada por coluna. */
const base: CnesRow = {
  CO_CNES: "2297256",
  CO_IBGE: "330490",
  NO_RAZAO_SOCIAL: "SECRETARIA MUNICIPAL DE SAUDE",
  NO_FANTASIA: "POLO SANITARIO RIO DO OURO DR AUGUSTO SENNA",
  TP_UNIDADE: "2",
  CO_CEP: "24753000",
  NO_LOGRADOURO: "AVENIDA EUGENIO BORGES",
  NU_ENDERECO: "S/N",
  NO_BAIRRO: "RIO DO OURO",
  NU_LATITUDE: "-22.888806",
  NU_LONGITUDE: "-42.988861",
  CO_NATUREZA_JUR: "1244",
  CO_MOTIVO_DESAB: "",
};

describe("parseCsvLine", () => {
  it("separa por ponto e vírgula, respeitando aspas, campos vazios e aspas dobradas", () => {
    expect(parseCsvLine('"19";"26";;"RUA A; FUNDOS";"DITO ""SANTO"""')).toEqual(["19", "26", "", "RUA A; FUNDOS", 'DITO "SANTO"']);
    expect(parseCsvLine("CO_CNES;\"CO_UNIDADE\";CO_UF")).toEqual(["CO_CNES", "CO_UNIDADE", "CO_UF"]);
  });
});

describe("mapCnesRow", () => {
  it("mapeia uma UBS pública ativa, com o nome do município", () => {
    expect(mapCnesRow(base, cities)).toEqual({
      cnesCode: 2297256, type: "UBS", cep: "24753000", neighborhood: "Rio do Ouro", city: "São Gonçalo", ibgeCode: "330490",
      isPublic: true, name: "Polo Sanitario Rio do Ouro Dr Augusto Senna", address: "Avenida Eugenio Borges, S/N",
      lat: -22.888806, lng: -42.988861,
    });
  });
  it.each([
    ["73", "UPA"], ["5", "HOSPITAL"], ["70", "CAPS"], ["43", "FARMACIA"], ["1", "UBS"],
  ])("tipo CNES %s vira %s", (code, type) => {
    expect(mapCnesRow({ ...base, TP_UNIDADE: code }, cities)?.type).toBe(type);
  });
  it("descarta cadastro desabilitado", () => {
    expect(mapCnesRow({ ...base, CO_MOTIVO_DESAB: "08" }, cities)).toBeNull();
  });
  it("descarta estabelecimento privado", () => {
    expect(mapCnesRow({ ...base, CO_NATUREZA_JUR: "2062" }, cities)).toBeNull();
  });
  it("descarta tipo que o app não usa", () => {
    expect(mapCnesRow({ ...base, TP_UNIDADE: "22" }, cities)).toBeNull();
  });
  it("descarta sem coordenada ou com coordenada fora do Brasil", () => {
    expect(mapCnesRow({ ...base, NU_LATITUDE: "", NU_LONGITUDE: "" }, cities)).toBeNull();
    expect(mapCnesRow({ ...base, NU_LATITUDE: "0", NU_LONGITUDE: "0" }, cities)).toBeNull();
    expect(mapCnesRow({ ...base, NU_LATITUDE: "40.7", NU_LONGITUDE: "-74.0" }, cities)).toBeNull();
  });
  it("descarta código CNES ou IBGE inválido", () => {
    expect(mapCnesRow({ ...base, CO_CNES: "abc" }, cities)).toBeNull();
    expect(mapCnesRow({ ...base, CO_IBGE: "33049" }, cities)).toBeNull();
  });
  it("CEP inválido vira null", () => {
    expect(mapCnesRow({ ...base, CO_CEP: "123" }, cities)?.cep).toBeNull();
  });
  it("usa a razão social quando não há nome fantasia", () => {
    expect(mapCnesRow({ ...base, NO_FANTASIA: "" }, cities)?.name).toBe("Secretaria Municipal de Saude");
  });
});

describe("dropMisplaced", () => {
  const unit = (cnesCode: number, ibgeCode: string, lat: number, lng: number): FacilityInput => ({
    cnesCode, ibgeCode, lat, lng, name: "x", type: "UBS", address: "", neighborhood: "", cep: null, city: "", isPublic: true,
  });
  it("tira a unidade com coordenada a mais de 60 km das outras do mesmo município", () => {
    const sg = [unit(1, "330490", -22.88, -42.98), unit(2, "330490", -22.85, -43.0), unit(3, "330490", -22.82, -43.04), unit(4, "330490", -15.8, -47.9)];
    const marica = [unit(5, "330270", -22.96, -42.95)];
    expect(dropMisplaced([...sg, ...marica]).map((u) => u.cnesCode).sort()).toEqual([1, 2, 3, 5]);
  });
});

describe("prettyName", () => {
  it("mantém siglas em maiúsculas e preposições em minúsculas", () => {
    expect(prettyName("USF DA PRAIA DE ITAIPUACU")).toBe("USF da Praia de Itaipuacu");
    expect(prettyName("CAPS II ZE GAROTO")).toBe("CAPS II Ze Garoto");
  });
});
