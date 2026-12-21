import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { unavailableModel } from "../../src/lib/model.js";
import { makeFacility, makeProfile, prisma, resetDb, noGeocoder } from "../helpers.js";

beforeEach(resetDb);
const app = (opts: { demoMode?: boolean } = {}) => createApp({ prisma, model: unavailableModel, geocoder: noGeocoder, ...opts });

describe("GET /api/facilities", () => {
  it("lista unidades com distância", async () => {
    await makeFacility({ name: "Polo" });
    const res = await request(app()).get("/api/facilities").query({ tipo: "UBS" });
    expect(res.status).toBe(200);
    expect(res.body.facilities[0]).toMatchObject({ name: "Polo", type: "UBS", distanceKm: 0 });
    expect(res.body.center).toHaveProperty("lat");
  });
  it("rejeita tipo desconhecido", async () => {
    expect((await request(app()).get("/api/facilities").query({ tipo: "OUTRO" })).status).toBe(400);
  });
  it("CEP inválido devolve mensagem amigável", async () => {
    const res = await request(app()).get("/api/facilities").query({ cep: "12" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/8 números/);
  });
});

describe("GET /api/rights", () => {
  it("devolve a vitrine de programas", async () => {
    const res = await request(app()).get("/api/rights");
    expect(res.body.rights.length).toBeGreaterThanOrEqual(5);
    expect(res.body.rights[0]).toHaveProperty("askTopic");
  });
});

describe("POST /api/demo/reset", () => {
  it("com DEMO_MODE desligado a rota não existe", async () => {
    expect((await request(app({ demoMode: false })).post("/api/demo/reset")).status).toBe(404);
  });

  it("apaga perfis, conversas, alertas e carteira, mas mantém as unidades do CNES", async () => {
    const p = await makeProfile();
    await makeFacility();
    await prisma.message.create({ data: { profileId: p.id, author: "CIDADAO", text: "oi" } });
    await prisma.case.create({ data: { profileId: p.id, priority: "AMARELO", priorityRank: 1, summary: "x", neighborhood: "Rio do Ouro" } });
    await prisma.healthRecordItem.create({ data: { profileId: p.id, kind: "CONDICAO_SINTOMA", label: "tosse" } });

    const res = await request(app({ demoMode: true })).post("/api/demo/reset");
    expect(res.status).toBe(200);

    for (const n of [prisma.case.count(), prisma.healthRecordItem.count(), prisma.message.count(), prisma.profile.count(), prisma.contact.count()]) {
      expect(await n).toBe(0);
    }
    expect(await prisma.facility.count()).toBe(1);
  });
});
