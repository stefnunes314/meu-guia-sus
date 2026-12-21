import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { fakeModel, makeProfile, makeTestApp, modelOutput, prisma, resetDb, uid } from "../helpers.js";

beforeEach(resetDb);

async function setup(result: Parameters<typeof fakeModel>[0] = modelOutput(), opts: { writeLimitPerMinute?: number } = {}) {
  const { model, calls } = fakeModel(result);
  const t = makeTestApp({ model, ...opts });
  const p = await makeProfile();
  const cookie = await t.asContact(p.contactId);
  const send = (fields: Record<string, string> = {}) =>
    request(t.app).post("/api/chat/messages").set("Cookie", cookie).send({ profileId: p.id, clientMessageId: uid(), ...fields });
  return { ...t, p, cookie, calls, send };
}

describe("POST /api/chat/messages", () => {
  it("envia texto e devolve a mensagem do cidadão e a resposta", async () => {
    const { send } = await setup(modelOutput({ reply: "A UBS mais perto fica a 800 m." }));
    const res = await send({ text: "onde tem UBS perto?" });
    expect(res.status).toBe(200);
    expect(res.body.messages.map((m: { author: string }) => m.author)).toEqual(["CIDADAO", "AGENTE"]);
    expect(res.body.messages[1].text.startsWith("A UBS mais perto fica a 800 m.")).toBe(true);
  });

  it("perfil inexistente devolve 404 sem expor detalhes", async () => {
    const { app, cookie } = await setup();
    const res = await request(app).post("/api/chat/messages").set("Cookie", cookie).send({ profileId: "nao-existe", clientMessageId: uid(), text: "oi" });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Perfil não encontrado." });
  });

  it("mensagem vazia devolve 400", async () => {
    const { send } = await setup();
    expect((await send({ text: "   " })).status).toBe(400);
  });
  it("corpo inválido devolve 400", async () => {
    const { app, cookie } = await setup();
    expect((await request(app).post("/api/chat/messages").set("Cookie", cookie).send({ text: "oi" })).status).toBe(400);
  });

  it("repetir o clientMessageId devolve o mesmo resultado", async () => {
    const { send, calls } = await setup();
    const id = "id-repetido-123";
    const a = await send({ clientMessageId: id, text: "oi" });
    const b = await send({ clientMessageId: id, text: "oi" });
    expect(b.body.messages.map((m: { id: string }) => m.id)).toEqual(a.body.messages.map((m: { id: string }) => m.id));
    expect(calls).toHaveLength(1);
  });

  it("IA fora do ar: ainda devolve 200 com mensagem acolhedora", async () => {
    const { send } = await setup(new Error("boom"));
    const res = await send({ text: "oi" });
    expect(res.status).toBe(200);
    expect(res.body.messages[1].text).toMatch(/tentar de novo/i);
    expect(JSON.stringify(res.body)).not.toMatch(/boom|Error|stack/);
  });

  it("limita requisições de escrita por minuto", async () => {
    const { send } = await setup(modelOutput(), { writeLimitPerMinute: 2 });
    expect((await send({ text: "oi" })).status).toBe(200);
    expect((await send({ text: "oi" })).status).toBe(200);
    const third = await send({ text: "oi" });
    expect(third.status).toBe(429);
    expect(third.body.error).toBeTruthy();
  });
});

describe("dono do perfil", () => {
  it("sem cookie de contato, ninguém conversa em um perfil (404, como se não existisse)", async () => {
    const { app, p } = await setup();
    const post = await request(app).post("/api/chat/messages").send({ profileId: p.id, clientMessageId: uid(), text: "oi" });
    expect(post.status).toBe(404);
    expect((await request(app).get("/api/chat/messages").query({ profileId: p.id })).status).toBe(404);
  });

  it("outro navegador não lê nem escreve no perfil alheio", async () => {
    const { app, asContact, p } = await setup();
    const intruso = await makeProfile({ name: "Intruso" });
    const cookie = await asContact(intruso.contactId);
    expect((await request(app).get("/api/chat/messages").set("Cookie", cookie).query({ profileId: p.id })).status).toBe(404);
    const post = await request(app).post("/api/chat/messages").set("Cookie", cookie).send({ profileId: p.id, clientMessageId: uid(), text: "oi" });
    expect(post.status).toBe(404);
    expect(await prisma.message.count({ where: { profileId: p.id } })).toBe(0);
  });

  it("cookie adulterado ou de contato que não existe mais não dá acesso", async () => {
    const { app, p, asContact } = await setup();
    expect((await request(app).get("/api/chat/messages").set("Cookie", "mgs_contact=lixo").query({ profileId: p.id })).status).toBe(404);
    const orfao = await asContact("contato-que-nao-existe");
    expect((await request(app).get("/api/chat/messages").set("Cookie", orfao).query({ profileId: p.id })).status).toBe(404);
  });
});

describe("GET /api/chat/messages", () => {
  it("lista mensagens em ordem e só do perfil pedido", async () => {
    const { app, cookie, p } = await setup();
    const outro = await prisma.profile.create({ data: { contactId: p.contactId, name: "B", relation: "DEPENDENTE", bond: "Irmão", ageGroup: "Adulto (18 a 59)", neighborhood: "Rio do Ouro" } });
    const post = (profileId: string, text: string) =>
      request(app).post("/api/chat/messages").set("Cookie", cookie).send({ profileId: profileId, clientMessageId: uid(), text: text });
    await post(p.id, "mensagem de A");
    await post(outro.id, "mensagem de B");
    const res = await request(app).get("/api/chat/messages").set("Cookie", cookie).query({ profileId: p.id });
    expect(res.body.messages.map((m: { author: string }) => m.author)).toEqual(["CIDADAO", "AGENTE"]);
    expect(JSON.stringify(res.body)).not.toContain("mensagem de B");
  });
});
