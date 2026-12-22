import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { fakeModel, makeTestApp, modelOutput, NEW_PROFILE, prisma, resetDb, uid } from "../helpers.js";

beforeEach(resetDb);

type Browser = ReturnType<typeof request.agent>;

const login = (browser: Browser, credential = "valid-ana") => browser.post("/api/auth/google").send({ credential });
const names = async (browser: Browser) => (await browser.get("/api/profiles")).body.profiles.map((p: { name: string }) => p.name);
const dependent = (name: string) => ({ name, relation: "DEPENDENTE", bond: "Mãe", ageGroup: "Idoso (60 ou mais)", neighborhood: "Rio do Ouro", cep: "24753-000" });

describe("login ligado aos perfis", () => {
  it("perfis criados antes do login passam a ser da conta e aparecem em outro navegador", async () => {
    const { app } = makeTestApp();
    const celular = request.agent(app);
    await celular.post("/api/profiles").send(NEW_PROFILE);
    await celular.post("/api/profiles").send(dependent("Dona Lúcia"));
    expect(await names(celular)).toEqual(["Ana", "Dona Lúcia"]);

    await login(celular);
    expect(await names(celular)).toEqual(["Ana", "Dona Lúcia"]); // continuam ali
    expect((await prisma.contact.findFirstOrThrow()).userId).not.toBeNull();

    const computador = request.agent(app); // outro navegador, sem nenhum cookie
    expect(await names(computador)).toEqual([]);
    await login(computador);
    expect(await names(computador)).toEqual(["Ana", "Dona Lúcia"]);
  });

  it("depois do login o cookie anônimo é apagado do navegador", async () => {
    const { app } = makeTestApp();
    const a = request.agent(app);
    await a.post("/api/profiles").send(NEW_PROFILE);
    const res = await login(a);
    const cookies = (res.headers["set-cookie"] as unknown as string[]).join(" | ");
    expect(cookies).toMatch(/mgs_session=[^;]+/);
    expect(cookies).toMatch(/mgs_contact=;/); // limpo
  });

  it("conversa e carteira funcionam de qualquer navegador logado", async () => {
    const { model } = fakeModel(modelOutput({ symptoms: ["tosse"] }));
    const { app } = makeTestApp({ model });
    const celular = request.agent(app);
    const profileId = (await celular.post("/api/profiles").send(NEW_PROFILE)).body.profile.id;
    await login(celular);
    await celular.post("/api/chat/messages").send({ profileId: profileId, clientMessageId: uid(), text: "estou com tosse" });

    const notebook = request.agent(app);
    await login(notebook);
    const chat = await notebook.get("/api/chat/messages").query({ profileId });
    expect(chat.body.messages.some((m: { text: string }) => m.text === "estou com tosse")).toBe(true);
    const wallet = await notebook.get(`/api/wallet/${profileId}`);
    expect(wallet.status).toBe(200);
    expect(wallet.body.conditions.map((c: { label: string }) => c.label)).toContain("tosse");
  });

  it("logado, o perfil novo já nasce na conta e o navegador não recebe cookie anônimo", async () => {
    const { app } = makeTestApp();
    const a = request.agent(app);
    await login(a); // conta sem nenhum perfil ainda
    const created = await a.post("/api/profiles").send(NEW_PROFILE);
    expect(created.status).toBe(201);
    expect(created.headers["set-cookie"]).toBeUndefined();
    expect((await prisma.contact.findFirstOrThrow()).userId).not.toBeNull();
    expect(await names(request.agent(app))).toEqual([]); // sem login, nada aparece
  });

  it("sair tira o acesso do navegador aos perfis da conta", async () => {
    const { app } = makeTestApp();
    const a = request.agent(app);
    const profileId = (await a.post("/api/profiles").send(NEW_PROFILE)).body.profile.id;
    await login(a);
    expect(await names(a)).toEqual(["Ana"]);

    await a.post("/api/auth/logout");
    expect(await names(a)).toEqual([]);
    expect((await a.get("/api/chat/messages").query({ profileId })).status).toBe(404);
    expect((await a.get(`/api/wallet/${profileId}`)).status).toBe(401);

    await login(a); // entrando de novo, tudo volta
    expect(await names(a)).toEqual(["Ana"]);
  });

  it("contas diferentes não veem os perfis uma da outra, nem no mesmo navegador", async () => {
    const { app } = makeTestApp();
    const compartilhado = request.agent(app);
    const profileId = (await compartilhado.post("/api/profiles").send(NEW_PROFILE)).body.profile.id;
    await login(compartilhado, "valid-ana");
    await compartilhado.post("/api/auth/logout");

    await login(compartilhado, "valid-bia");
    expect(await names(compartilhado)).toEqual([]);
    expect((await compartilhado.get("/api/chat/messages").query({ profileId })).status).toBe(404);
    expect((await compartilhado.get(`/api/wallet/${profileId}`)).status).toBe(404);
  });

  it("perfis de dois navegadores se juntam quando a mesma conta entra nos dois, com um só titular", async () => {
    const { app } = makeTestApp();
    const a = request.agent(app);
    await a.post("/api/profiles").send(NEW_PROFILE);
    await login(a);

    const b = request.agent(app);
    await b.post("/api/profiles").send({ ...NEW_PROFILE, name: "Ana do celular" }); // anônimo, também titular
    expect(await names(b)).toEqual(["Ana do celular"]);
    await login(b);
    expect(await names(b)).toEqual(["Ana", "Ana do celular"]);
    const all = (await b.get("/api/profiles")).body.profiles;
    expect(all.filter((p: { relation: string }) => p.relation === "TITULAR")).toHaveLength(1);
  });

  it("login recusado não liga nem apaga nada", async () => {
    const { app } = makeTestApp();
    const a = request.agent(app);
    await a.post("/api/profiles").send(NEW_PROFILE);
    expect((await login(a, "token-falso")).status).toBe(401);
    expect(await names(a)).toEqual(["Ana"]); // continua anônimo e com acesso
    expect((await prisma.contact.findFirstOrThrow()).userId).toBeNull();
  });
});
