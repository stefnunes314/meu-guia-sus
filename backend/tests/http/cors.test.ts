import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createContactDeps } from "../../src/http/contacts.js";
import { createJwtSessions } from "../../src/adapters/jwtSessions.js";
import { makeTestApp, makeTestAuth, noGeocoder, prisma, resetDb } from "../helpers.js";
import { createApp } from "../../src/app.js";
import { unavailableModel } from "../../src/lib/model.js";

beforeEach(resetDb);

const FRONT = "https://meuguiasus.com.br";
const app = () => makeTestApp({ frontendOrigins: [FRONT] }).app;
const profile = { name: "Ana", relation: "TITULAR", ageGroup: "Adulto (18 a 59)", neighborhood: "Rio do Ouro", cep: "24753-000" };

describe("front-end em outro domínio (CORS)", () => {
  it("o front autorizado recebe a liberação com cookies", async () => {
    const res = await request(app()).get("/api/health").set("Origin", FRONT);
    expect(res.headers["access-control-allow-origin"]).toBe(FRONT);
    expect(res.headers["access-control-allow-credentials"]).toBe("true");
    expect(res.headers["cross-origin-resource-policy"]).toBe("cross-origin");
  });
  it("responde à pré-verificação (preflight) do navegador para POST com JSON", async () => {
    const res = await request(app()).options("/api/profiles").set("Origin", FRONT)
      .set("Access-Control-Request-Method", "POST").set("Access-Control-Request-Headers", "content-type");
    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBe(FRONT);
    expect(res.headers["access-control-allow-methods"]).toContain("POST");
  });
  it("outro site não recebe liberação para ler as respostas", async () => {
    const res = await request(app()).get("/api/health").set("Origin", "https://site-malicioso.com");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("trava de origem nas escritas (CSRF)", () => {
  it("escrita vinda do front autorizado passa", async () => {
    expect((await request(app()).post("/api/profiles").set("Origin", FRONT).send(profile)).status).toBe(201);
  });
  it("escrita vinda de outro site é recusada com 403, sem criar nada", async () => {
    const res = await request(app()).post("/api/profiles").set("Origin", "https://site-malicioso.com").send(profile);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "Origem não permitida." });
    expect(await prisma.profile.count()).toBe(0);
  });
  it("leitura de outro site não é bloqueada (a resposta só não fica legível para ele)", async () => {
    expect((await request(app()).get("/api/health").set("Origin", "https://site-malicioso.com")).status).toBe(200);
  });
  it("o próprio endereço da API (site servido junto, no Docker) continua podendo escrever", async () => {
    const res = await request(app()).post("/api/profiles").set("Host", "api.exemplo.com").set("Origin", "http://api.exemplo.com").send(profile);
    expect(res.status).toBe(201);
  });
});

describe("cookie entre domínios", () => {
  it("com SameSite=None o cookie sai como SameSite=None; Secure", async () => {
    const contacts = createContactDeps({
      tokens: createJwtSessions("segredo-de-contato-com-mais-de-32-caracteres!", 3600, "meu-guia-sus-contact"),
      cookieSecure: true,
      cookieSameSite: "none",
    });
    const auth = makeTestAuth({ cookieSecure: true, cookieSameSite: "none" }).auth;
    const a = createApp({ prisma, model: unavailableModel, geocoder: noGeocoder, auth, contacts, frontendOrigins: [FRONT], writeLimitPerMinute: 1000 });
    const created = await request(a).post("/api/profiles").set("Origin", FRONT).send(profile);
    expect(created.headers["set-cookie"]?.[0]).toMatch(/SameSite=None/i);
    expect(created.headers["set-cookie"]?.[0]).toMatch(/Secure/i);
    const login = await request(a).post("/api/auth/google").set("Origin", FRONT).send({ credential: "valid-ana" });
    expect(String(login.headers["set-cookie"])).toMatch(/SameSite=None.*Secure|Secure.*SameSite=None/i);
  });
});
