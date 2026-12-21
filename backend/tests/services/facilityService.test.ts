import { beforeEach, describe, expect, it } from "vitest";
import { searchFacilities } from "../../src/services/facilityService.js";
import type { Geocoder } from "../../src/services/geocoder.js";
import { makeFacility, prisma, resetDb } from "../helpers.js";

beforeEach(resetDb);

const noLoc: Geocoder = { locateCep: async () => null };
const at = (lat: number, lng: number, neighborhood: string | null = null): Geocoder => ({ locateCep: async () => ({ lat, lng, neighborhood }) });
const search = (p: Parameters<typeof searchFacilities>[1], g: Geocoder = noLoc) => searchFacilities({ prisma, geocoder: g }, p);

// Pontos próximos do Polo Sanitário Rio do Ouro (-22.888806, -42.988861)
async function seedRegion() {
  await makeFacility({ name: "Polo Rio do Ouro", neighborhood: "Rio do Ouro", cep: "24753000", lat: -22.888806, lng: -42.988861 });
  await makeFacility({ name: "USF Engenho do Roçado", neighborhood: "Engenho do Roçado", cep: "24752650", lat: -22.8955, lng: -42.9885 });
  await makeFacility({ name: "UPA Colubandê", type: "UPA", neighborhood: "Colubandê", cep: "24753560", lat: -22.8355, lng: -43.0058 });
  await makeFacility({ name: "CAPS Zé Garoto", type: "CAPS", neighborhood: "Zé Garoto", cep: "24440225", lat: -22.8235, lng: -43.0405 });
  await makeFacility({ name: "Farmácia Centro", type: "FARMACIA", neighborhood: "Centro", cep: "24445440", lat: -22.8215, lng: -43.0452 });
  await makeFacility({ name: "Clínica privada", isPublic: false });
}

describe("searchFacilities", () => {
  it("sem filtros, ordena por distância a partir do centro configurado e ignora unidades privadas", async () => {
    await seedRegion();
    const r = await search({});
    expect(r.facilities[0].name).toBe("Polo Rio do Ouro");
    expect(r.facilities[0].distanceKm).toBe(0);
    const d = r.facilities.map((f) => f.distanceKm);
    expect(d).toEqual([...d].sort((a, b) => a - b));
    expect(r.facilities.some((f) => f.name === "Clínica privada")).toBe(false);
    expect(r.notice).toBeNull();
  });

  it.each([
    ["UBS", ["UBS"]],
    ["UPA", ["UPA", "HOSPITAL"]],
    ["CAPS", ["CAPS"]],
    ["VACINAS_REMEDIOS", ["UBS", "FARMACIA"]],
  ] as const)("filtro %s devolve só os tipos certos", async (tipo, types) => {
    await seedRegion();
    const r = await search({ tipo });
    expect(r.facilities.length).toBeGreaterThan(0);
    expect(r.facilities.every((f) => types.includes(f.type as never))).toBe(true);
  });

  it("bairro da demonstração usa o Polo como referência e não avisa", async () => {
    await seedRegion();
    const r = await search({ bairro: "rio do ouro" });
    expect(r.notice).toBeNull();
    expect(r.center.lat).toBeCloseTo(-22.888806, 4);
  });

  it("bairro com unidades centra nelas, ignorando acento e maiúsculas", async () => {
    await seedRegion();
    const r = await search({ bairro: "COLUBANDE" });
    expect(r.notice).toBeNull();
    expect(r.facilities[0].name).toBe("UPA Colubandê");
  });

  it("bairro sem unidade mostra as mais próximas e avisa", async () => {
    await seedRegion();
    const r = await search({ bairro: "Bairro Que Não Existe" });
    expect(r.notice).toMatch(/exatamente/);
    expect(r.facilities.length).toBeGreaterThan(0);
  });

  it("CEP é geocodificado e as unidades vêm ordenadas a partir dele", async () => {
    await seedRegion();
    const r = await search({ cep: "24440-225" }, at(-22.8235, -43.0405, "Zé Garoto"));
    expect(r.center).toEqual({ lat: -22.8235, lng: -43.0405 });
    expect(r.facilities[0].name).toMatch(/CAPS Zé Garoto|Farmácia Centro/);
    expect(r.notice).toBeNull();
  });

  it("CEP de bairro sem unidade própria mostra as mais próximas, sem aviso", async () => {
    await seedRegion();
    const r = await search({ cep: "24753100" }, at(-22.86, -43.0, "Bairro Sem Unidade"));
    expect(r.notice).toBeNull();
    expect(r.facilities.length).toBeGreaterThan(0);
    expect(r.facilities[0].distanceKm).toBeLessThanOrEqual(15);
  });
  it("CEP a mais de 15 km da unidade mais próxima avisa a distância", async () => {
    await seedRegion();
    const r = await search({ cep: "20000000" }, at(-22.62, -43.0, "Longe"));
    expect(r.notice).toMatch(/mais próxima desse CEP fica a \d+(\.\d+)? km/);
    expect(r.facilities[0].distanceKm).toBeGreaterThan(15);
  });
  it("CEP de outra região não lista unidades a mais de 50 km (nada de São Gonçalo para um CEP de São Paulo)", async () => {
    await seedRegion();
    const r = await search({ cep: "01310000" }, at(-23.563, -46.654, "Bela Vista"));
    expect(r.center).toEqual({ lat: -23.563, lng: -46.654 });
    expect(r.facilities).toEqual([]);
    expect(r.notice).toMatch(/Não encontrei unidade pública a até 50 km/);
  });
  it("bairro sem CEP procura só no município da demonstração (o mesmo nome existe em outras cidades)", async () => {
    await seedRegion();
    await makeFacility({ name: "UBS Ipiíba Niterói", neighborhood: "Ipiiba", city: "Niterói", ibgeCode: "330330", lat: -22.88, lng: -43.0 });
    const r = await search({ bairro: "Ipiiba" });
    expect(r.notice).toMatch(/exatamente/);
  });
  it("CEP de outro município lista as unidades do entorno dele, de qualquer município", async () => {
    await seedRegion();
    await makeFacility({ name: "USF Itaipuaçu", neighborhood: "Itaipuaçu", city: "Maricá", ibgeCode: "330270", lat: -22.9668, lng: -42.9137 });
    const r = await search({ cep: "24933080" }, at(-22.9694, -42.9118, "Jardim Atlântico Leste (Itaipuaçu)"));
    expect(r.center).toEqual({ lat: -22.9694, lng: -42.9118 });
    expect(r.facilities[0].name).toBe("USF Itaipuaçu");
    expect(r.facilities[0].distanceKm).toBeLessThan(1);
    expect(r.notice).toBeNull();
  });
  it("CEP que não pôde ser localizado não lista unidades de outro lugar nem mostra aviso", async () => {
    await seedRegion();
    const r = await search({ cep: "24753000" }, noLoc);
    expect(r.facilities).toEqual([]);
    expect(r.notice).toBeNull();
  });

  it("CEP com tamanho errado devolve 400", async () => {
    await expect(search({ cep: "123" })).rejects.toMatchObject({ status: 400 });
  });

});
