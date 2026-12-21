import { beforeEach, describe, expect, it } from "vitest";
import { createGeocoder } from "../../src/services/geocoder.js";
import { prisma, resetDb } from "../helpers.js";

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

  it("Nominatim sem resultado devolve null", async () => {
    const { fn } = fakeFetch({ "viacep.com.br": () => json(viacep), "nominatim": () => json([]) });
    expect(await createGeocoder(prisma, fn).locateCep("24753000")).toBeNull();
  });
});
