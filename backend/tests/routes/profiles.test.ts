import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { makeProfile, makeTestApp, NEW_PROFILE, prisma, resetDb } from "../helpers.js";

beforeEach(resetDb);
const cookieOf = (res: request.Response) => (res.headers["set-cookie"] as unknown as string[] | undefined)?.[0] ?? "";

describe("GET /api/profiles", () => {
  it("sem perfis criados, a lista é vazia (não há perfis de demonstração)", async () => {
    const { app } = makeTestApp();
    const res = await request(app).get("/api/profiles");
    expect(res.body).toEqual({ profiles: [] });
    expect(await prisma.profile.count()).toBe(0);
  });

  it("cada navegador vê só os próprios perfis", async () => {
    const { app, asContact } = makeTestApp();
    const a = await makeProfile({ name: "Perfil da A" });
    const b = await makeProfile({ name: "Perfil da B" });
    const res = await request(app).get("/api/profiles").set("Cookie", await asContact(a.contactId));
    expect(res.body.profiles.map((p: { name: string }) => p.name)).toEqual(["Perfil da A"]);
    expect(JSON.stringify(res.body)).not.toContain(b.id);
  });
});

describe("POST /api/profiles", () => {
  it("primeiro uso: cria o contato, grava o cookie e já deixa a mensagem de boas-vindas", async () => {
    const { app } = makeTestApp();
    const res = await request(app).post("/api/profiles").send(NEW_PROFILE);
    expect(res.status).toBe(201);
    expect(res.body.profile).toMatchObject({ name: "Ana", relation: "TITULAR", ageGroup: "Adulto (18 a 59)", neighborhood: "Rio do Ouro" });

    const cookie = cookieOf(res);
    expect(cookie).toMatch(/^mgs_contact=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);

    const msgs = await prisma.message.findMany({ where: { profileId: res.body.profile.id } });
    expect(msgs).toHaveLength(1);
    expect(msgs[0].author).toBe("AGENTE");
  });

  it("com o cookie, os próximos perfis entram no mesmo contato e a lista os mostra", async () => {
    const { app } = makeTestApp();
    const agent = request.agent(app);
    await agent.post("/api/profiles").send(NEW_PROFILE);
    const dep = await agent.post("/api/profiles").send({ name: "Dona Lúcia", relation: "DEPENDENTE", bond: "Mãe", ageGroup: "Idoso (60 ou mais)", neighborhood: "Rio do Ouro", cep: "24753-000" });
    expect(dep.status).toBe(201);
    expect(dep.headers["set-cookie"]).toBeUndefined(); // contato já existia
    expect(dep.body.profile).toMatchObject({ bond: "Mãe", cep: "24753-000" });

    const list = await agent.get("/api/profiles");
    expect(list.body.profiles.map((p: { name: string }) => p.name)).toEqual(["Ana", "Dona Lúcia"]);
    expect(await prisma.contact.count()).toBe(1);
  });

  it("não permite dois titulares no mesmo contato", async () => {
    const { app } = makeTestApp();
    const agent = request.agent(app);
    await agent.post("/api/profiles").send(NEW_PROFILE);
    const second = await agent.post("/api/profiles").send({ ...NEW_PROFILE, name: "Outra" });
    expect(second.status).toBe(409);
    expect(second.body.error).toMatch(/titular/);
  });

  it("limita a 10 perfis por contato", async () => {
    const { app } = makeTestApp();
    const agent = request.agent(app);
    await agent.post("/api/profiles").send(NEW_PROFILE);
    for (let i = 0; i < 9; i++) {
      expect((await agent.post("/api/profiles").send({ name: `Dep ${i}`, relation: "DEPENDENTE", bond: "Outro", ageGroup: "Criança (0 a 11)", neighborhood: "Rio do Ouro", cep: "24753-000" })).status).toBe(201);
    }
    const extra = await agent.post("/api/profiles").send({ name: "Mais um", relation: "DEPENDENTE", bond: "Outro", ageGroup: "Criança (0 a 11)", neighborhood: "Rio do Ouro", cep: "24753-000" });
    expect(extra.status).toBe(409);
  });

  it.each([
    ["nome vazio", { ...NEW_PROFILE, name: "  " }],
    ["nome grande demais", { ...NEW_PROFILE, name: "x".repeat(41) }],
    ["faixa etária fora da lista", { ...NEW_PROFILE, ageGroup: "42 anos" }],
    ["vínculo ausente em dependente", { ...NEW_PROFILE, relation: "DEPENDENTE" }],
    ["CEP inválido", { ...NEW_PROFILE, cep: "123" }],
    ["bairro curto demais", { ...NEW_PROFILE, neighborhood: "x" }],
    ["parentesco inválido", { ...NEW_PROFILE, relation: "AMIGO" }],
  ])("corpo inválido (%s): 400 e nada criado", async (_n, body) => {
    const { app } = makeTestApp();
    const res = await request(app).post("/api/profiles").send(body);
    expect(res.status).toBe(400);
    expect(await prisma.profile.count()).toBe(0);
    expect(await prisma.contact.count()).toBe(0);
  });

  it("CEP é obrigatório: é por ele que o agente acha a unidade mais próxima", async () => {
    const { app } = makeTestApp();
    for (const cep of [undefined, ""]) {
      const res = await request(app).post("/api/profiles").send({ ...NEW_PROFILE, cep });
      expect(res.status).toBe(400);
    }
    expect(await prisma.profile.count()).toBe(0);
  });

  it("cookie de contato que não existe mais: cria um contato novo em vez de falhar", async () => {
    const { app, asContact } = makeTestApp();
    const res = await request(app).post("/api/profiles").set("Cookie", await asContact("contato-apagado")).send(NEW_PROFILE);
    expect(res.status).toBe(201);
    expect(cookieOf(res)).toMatch(/^mgs_contact=/);
  });

  it("limita criações por minuto (429)", async () => {
    const { app } = makeTestApp({ writeLimitPerMinute: 1 });
    expect((await request(app).post("/api/profiles").send(NEW_PROFILE)).status).toBe(201);
    expect((await request(app).post("/api/profiles").send({ ...NEW_PROFILE, name: "B" })).status).toBe(429);
  });
});
