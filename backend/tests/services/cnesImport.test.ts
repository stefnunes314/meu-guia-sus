import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import type { FacilityInput } from "../../src/domain/cnes.js";
import { CNES_CSV_URL, IBGE_MUNICIPIOS_URL, importCnes, parseCnes, saveCnes, zipCsvLines } from "../../src/services/cnesImport.js";
import { makeFacility, prisma, resetDb } from "../helpers.js";

beforeEach(resetDb);

/** Zip pequeno no formato do arquivo nacional (Latin-1, CRLF): 1 unidade de São Gonçalo, 1 de Maricá, 1 privada e 1 desativada. */
const MINI_ZIP = path.join(path.dirname(fileURLToPath(import.meta.url)), "../fixtures/cnes-mini.zip");
const CITIES = new Map([["330490", "São Gonçalo"], ["330270", "Maricá"]]);

const unit = (cnesCode: number, over: Partial<FacilityInput> = {}): FacilityInput => ({
  cnesCode, name: `Unidade ${cnesCode}`, type: "UBS", address: "Rua A, 1", neighborhood: "Centro", cep: null,
  city: "Maricá", ibgeCode: "330270", lat: -22.96, lng: -42.92, isPublic: true, ...over,
});

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
const ibge = [{ "municipio-id": 3304904, "municipio-nome": "São Gonçalo" }, { "municipio-id": 3302700, "municipio-nome": "Maricá" }];

describe("leitura do arquivo do CNES", () => {
  it("lê o zip em Latin-1 e aproveita só as unidades públicas ativas", async () => {
    const r = await parseCnes(zipCsvLines(MINI_ZIP), CITIES);
    expect(r.rows).toBe(4);
    expect(r.units.map((u) => u.cnesCode).sort()).toEqual([2297256, 9000001]);
    const marica = r.units.find((u) => u.cnesCode === 9000001)!;
    expect(marica).toMatchObject({ name: "USF Itaipuaçu", neighborhood: "Jardim Atlântico", city: "Maricá", ibgeCode: "330270" });
  });
  it("recusa um arquivo que não é o do CNES", async () => {
    async function* lines() { yield "nome;idade"; yield "ana;30"; }
    await expect(parseCnes(lines(), CITIES)).rejects.toThrow(/formato esperado/);
  });
});

describe("saveCnes", () => {
  it("cria as novas, atualiza as existentes mantendo o id e apaga as que saíram", async () => {
    const kept = await makeFacility({ name: "Nome antigo", ibgeCode: "330270", city: "Maricá" });
    const gone = await makeFacility({ name: "Fechou" });
    const r = await saveCnes(prisma, [unit(kept.cnesCode, { name: "Nome novo" }), unit(777)], { force: true });
    expect(r).toEqual({ total: 2, created: 1, updated: 1, removed: 1 });
    const after = await prisma.facility.findUniqueOrThrow({ where: { cnesCode: kept.cnesCode } });
    expect(after.id).toBe(kept.id); // mesmo id: links e casos continuam valendo
    expect(after.name).toBe("Nome novo");
    expect(await prisma.facility.findUnique({ where: { id: gone.id } })).toBeNull();
  });
  it("arquivo com bem menos unidades do que o banco não altera nada", async () => {
    for (let i = 0; i < 4; i++) await makeFacility();
    await expect(saveCnes(prisma, [unit(1)])).rejects.toThrow(/incompleto/);
    expect(await prisma.facility.count()).toBe(4);
  });
  it("rodar de novo com o mesmo arquivo não cria nem apaga nada", async () => {
    await saveCnes(prisma, [unit(1), unit(2)]);
    expect(await saveCnes(prisma, [unit(1), unit(2)])).toEqual({ total: 2, created: 0, updated: 2, removed: 0 });
  });
});

describe("importCnes", () => {
  it("baixa o arquivo nacional e os nomes do IBGE e grava no banco", async () => {
    const fs = await import("node:fs");
    const zip = fs.readFileSync(MINI_ZIP);
    const urls: string[] = [];
    const fetchFn = (async (url: string | URL) => {
      urls.push(String(url));
      if (String(url) === CNES_CSV_URL) return new Response(zip);
      if (String(url) === IBGE_MUNICIPIOS_URL) return json(ibge);
      return new Response("", { status: 404 });
    }) as typeof fetch;
    const r = await importCnes(prisma, { fetchFn });
    expect(urls).toEqual([CNES_CSV_URL, IBGE_MUNICIPIOS_URL]);
    expect(r).toMatchObject({ rows: 4, total: 2, created: 2, removed: 0 });
    expect((await prisma.facility.findUniqueOrThrow({ where: { cnesCode: 9000001 } })).city).toBe("Maricá");
  });
  it("download que falha não mexe no banco", async () => {
    await makeFacility();
    const fetchFn = (async () => new Response("", { status: 403 })) as typeof fetch;
    await expect(importCnes(prisma, { fetchFn })).rejects.toThrow(/403/);
    expect(await prisma.facility.count()).toBe(1);
  });
});
