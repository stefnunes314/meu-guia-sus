import { beforeEach, describe, expect, it } from "vitest";
import { createGeocoder } from "../../src/services/geocoder.js";
import { makeFacility, prisma, resetDb } from "../helpers.js";

beforeEach(resetDb);

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function fakeFetch(routes: Record<string, () => Response>) {
  const calls: string[] = [];
  const fn = (async (url: string | URL) => {
    const u = String(url);
    calls.push(u);
    const key = Object.keys(routes).find((k) => u.includes(k));
    if (!key) return json({}, 404);
    return routes[key]();
  }) as typeof fetch;
  return { fn, calls };
}

const viacep = { logradouro: "Avenida Eugenio Borges", bairro: "Rio do Ouro", localidade: "São Gonçalo", uf: "RJ", ibge: "3304904" };

describe("createGeocoder", () => {
  it("resolve o CEP pelo ViaCEP e geocodifica pelo Nominatim", async () => {
    const { fn } = fakeFetch({ "viacep.com.br": () => json(viacep), "nominatim": () => json([{ lat: "-22.8888", lon: "-42.9888" }]) });
    const loc = await createGeocoder(prisma, fn).locateCep("24753000");
    expect(loc).toEqual({ lat: -22.8888, lng: -42.9888, neighborhood: "Rio do Ouro" });
  });

  it("guarda no cache e não chama os serviços de novo", async () => {
    const { fn, calls } = fakeFetch({ "viacep.com.br": () => json(viacep), "nominatim": () => json([{ lat: "-22.8", lon: "-43.0" }]) });
    const g = createGeocoder(prisma, fn);
    await g.locateCep("24753000");
    const before = calls.length;
    const again = await g.locateCep("24753000");
    expect(calls.length).toBe(before);
    expect(again).toMatchObject({ lat: -22.8, lng: -43.0, neighborhood: "Rio do Ouro" });
  });

  it("tenta só o bairro quando o endereço completo não é encontrado", async () => {
    let n = 0;
    const { fn } = fakeFetch({
      "viacep.com.br": () => json(viacep),
      "nominatim": () => (n++ === 0 ? json([]) : json([{ lat: "-22.9", lon: "-43.1" }])),
    });
    const loc = await createGeocoder(prisma, fn).locateCep("24753000");
    expect(loc).toMatchObject({ lat: -22.9, lng: -43.1 });
  });

  it("CEP inexistente devolve null e não guarda nada", async () => {
    const { fn } = fakeFetch({ "viacep.com.br": () => json({ erro: true }) });
    expect(await createGeocoder(prisma, fn).locateCep("99999999")).toBeNull();
    expect(await prisma.geocodeCache.count()).toBe(0);
  });

  it("serviço fora do ar devolve null sem lançar erro", async () => {
    const down = (async () => { throw new Error("rede caiu"); }) as typeof fetch;
    expect(await createGeocoder(prisma, down).locateCep("24753000")).toBeNull();
  });

  it("Nominatim sem resultado e sem unidade conhecida no município devolve null", async () => {
    const { fn } = fakeFetch({ "viacep.com.br": () => json(viacep), "nominatim": () => json([]) });
    expect(await createGeocoder(prisma, fn).locateCep("24753000")).toBeNull();
  });
});

describe("createGeocoder sem o OpenStreetMap (servidor bloqueado)", () => {
  const blocked = () => new Response("", { status: 403 });
  const viacepComIbge = { ...viacep, bairro: "Zé Garoto", ibge: "3304904" };
  it("usa o centro das unidades do CNES do mesmo bairro e município", async () => {
    await makeFacility({ name: "A", neighborhood: "Ze Garoto", lat: -22.82, lng: -43.04 });
    await makeFacility({ name: "B", neighborhood: "Ze Garoto", lat: -22.84, lng: -43.06 });
    await makeFacility({ name: "Outro bairro", neighborhood: "Centro", lat: -22.7, lng: -43.2 });
    const logs: string[] = [];
    const { fn } = fakeFetch({ "viacep.com.br": () => json(viacepComIbge), "nominatim": blocked });
    const loc = await createGeocoder(prisma, fn, (e, d) => logs.push(`${e}:${d?.service}:${d?.status}`)).locateCep("24440225");
    expect(loc?.lat).toBeCloseTo(-22.83, 5);
    expect(loc?.lng).toBeCloseTo(-43.05, 5);
    expect(loc?.neighborhood).toBe("Zé Garoto");
    expect(logs).toContain("geocoder_falhou:nominatim:403"); // aparece nos logs do servidor
    expect(await prisma.geocodeCache.count()).toBe(1);
  });
  it("aceita o bairro entre parênteses: 'Jardim Atlântico Leste (Itaipuaçu)' casa com 'Itaipuacu'", async () => {
    await makeFacility({ name: "USF", neighborhood: "Itaipuacu", ibgeCode: "330270", city: "Maricá", lat: -22.96, lng: -42.95 });
    const { fn } = fakeFetch({
      "viacep.com.br": () => json({ logradouro: "Av. Itaipuaçu", bairro: "Jardim Atlântico Leste (Itaipuaçu)", localidade: "Maricá", uf: "RJ", ibge: "3302700" }),
      "nominatim": blocked,
    });
    expect(await createGeocoder(prisma, fn).locateCep("24933080")).toMatchObject({ lat: -22.96, lng: -42.95 });
  });
  it("unidade com o mesmo CEP vale mais que o bairro", async () => {
    await makeFacility({ name: "Polo", cep: "24753000", lat: -22.888, lng: -42.988 });
    const { fn } = fakeFetch({ "viacep.com.br": () => json({ ...viacep, ibge: "3304904" }), "nominatim": blocked });
    expect(await createGeocoder(prisma, fn).locateCep("24753000")).toMatchObject({ lat: -22.888, lng: -42.988 });
  });
  it("sem bairro conhecido, usa o centro das unidades do município", async () => {
    await makeFacility({ name: "A", neighborhood: "X", cep: "24000001", lat: -22.8, lng: -43.0 });
    await makeFacility({ name: "B", neighborhood: "Y", cep: "24000002", lat: -22.9, lng: -43.1 });
    const { fn } = fakeFetch({ "viacep.com.br": () => json({ ...viacep, bairro: "Bairro Novo", ibge: "3304904" }), "nominatim": blocked });
    const loc = await createGeocoder(prisma, fn).locateCep("24999999");
    expect(loc?.lat).toBeCloseTo(-22.85, 5);
  });
  it("ViaCEP fora do ar: o endereço vem da BrasilAPI", async () => {
    await makeFacility({ name: "A", neighborhood: "Rio do Ouro", lat: -22.888, lng: -42.988 });
    const { fn, calls } = fakeFetch({
      "viacep.com.br": () => new Response("", { status: 503 }),
      "brasilapi.com.br": () => json({ street: "Av. Eugenio Borges", neighborhood: "Rio do Ouro", city: "São Gonçalo", state: "RJ", ibge: { city: "3304904" } }),
      "nominatim": blocked,
    });
    expect(await createGeocoder(prisma, fn).locateCep("24753000")).toMatchObject({ lat: -22.888, neighborhood: "Rio do Ouro" });
    expect(calls.some((u) => u.includes("brasilapi.com.br/api/cep/v2/24753000"))).toBe(true);
  });
  it("CEP que o ViaCEP diz não existir não consulta a BrasilAPI", async () => {
    const { fn, calls } = fakeFetch({ "viacep.com.br": () => json({ erro: "true" }) });
    expect(await createGeocoder(prisma, fn).locateCep("99999999")).toBeNull();
    expect(calls.some((u) => u.includes("brasilapi"))).toBe(false);
  });
});
