import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { ANA, BIA, makeProfile, makeTestApp, makeTestAuth, resetDb } from "../helpers.js";

beforeEach(resetDb);

const appWith = (auth = makeTestAuth().auth) => makeTestApp({ auth }).app;
const cookieOf = (res: request.Response) => (res.headers["set-cookie"] as unknown as string[] | undefined)?.[0] ?? "";
const sessionPair = (res: request.Response) => cookieOf(res).split(";")[0];

describe("POST /api/auth/google", () => {
  it("login válido: devolve o usuário e grava cookie HttpOnly, SameSite=Lax, com validade", async () => {
    const res = await request(appWith()).post("/api/auth/google").send({ credential: "valid-ana" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, user: { name: "Ana Souza", email: "ana@exemplo.com", picture: "https://exemplo.com/ana.jpg" } });

    const cookie = cookieOf(res);
    expect(cookie).toMatch(/^mgs_session=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//);
    expect(cookie).toMatch(/Max-Age=3600/);
    expect(cookie).not.toMatch(/Secure/i); // só em produção
  });

  it("em produção o cookie sai com Secure", async () => {
    const res = await request(appWith(makeTestAuth({ cookieSecure: true }).auth)).post("/api/auth/google").send({ credential: "valid-ana" });
    expect(cookieOf(res)).toMatch(/Secure/i);
  });

  it("o token da sessão não vai no corpo da resposta", async () => {
    const res = await request(appWith()).post("/api/auth/google").send({ credential: "valid-ana" });
    const token = sessionPair(res).split("=")[1];
    expect(JSON.stringify(res.body)).not.toContain(token);
  });

  it("credencial inválida: 401 com mensagem amigável e sem cookie", async () => {
    const res = await request(appWith()).post("/api/auth/google").send({ credential: "token-falso" });
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/Google/);
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it.each([
    ["sem credential", {}],
    ["credential vazia", { credential: "" }],
    ["credential não texto", { credential: 123 }],
  ])("corpo inválido (%s): 400", async (_n, body) => {
    const res = await request(appWith()).post("/api/auth/google").send(body);
    expect(res.status).toBe(400);
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("sem GOOGLE_CLIENT_ID no servidor: 503 sem detalhes internos", async () => {
    const { AuthConfigError } = await import("../../src/use-cases/ports.js");
    const auth = makeTestAuth({ verifier: { verify: async () => { throw new AuthConfigError(); } } }).auth;
    const res = await request(appWith(auth)).post("/api/auth/google").send({ credential: "x" });
    expect(res.status).toBe(503);
    expect(res.body.error).toMatch(/não está disponível/);
  });

  it("limita tentativas por IP (429)", async () => {
    const app = appWith(makeTestAuth({ loginLimit: 3 }).auth);
    const attempt = () => request(app).post("/api/auth/google").send({ credential: "token-falso" });
    for (let i = 0; i < 3; i++) expect((await attempt()).status).toBe(401);
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toMatch(/tentativas/i);
  });
});

describe("GET /api/auth/me", () => {
  it("com sessão válida devolve o usuário", async () => {
    const app = appWith();
    const login = await request(app).post("/api/auth/google").send({ credential: "valid-ana" });
    const me = await request(app).get("/api/auth/me").set("Cookie", sessionPair(login));
    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({ name: "Ana Souza", email: "ana@exemplo.com" });
  });

  it("sem cookie, com cookie adulterado ou de sessão expirada: 401", async () => {
    const app = appWith();
    expect((await request(app).get("/api/auth/me")).status).toBe(401);
    expect((await request(app).get("/api/auth/me").set("Cookie", "mgs_session=lixo")).status).toBe(401);

    const login = await request(app).post("/api/auth/google").send({ credential: "valid-ana" });
    const tampered = sessionPair(login).slice(0, -3) + "xyz";
    expect((await request(app).get("/api/auth/me").set("Cookie", tampered)).status).toBe(401);
  });

  it("a sessão sobrevive ao reinício do servidor (o usuário está no banco)", async () => {
    const t = makeTestAuth();
    const cookie = await t.cookieFor();
    const reiniciado = makeTestAuth({ sessions: t.auth.sessions }); // novo app, mesmo segredo e mesmo banco
    expect((await request(appWith(reiniciado.auth)).get("/api/auth/me").set("Cookie", cookie)).status).toBe(200);
  });

  it("sessão de uma conta que foi apagada: 401", async () => {
    const t = makeTestAuth();
    const cookie = await t.cookieFor();
    const { prisma } = await import("../helpers.js");
    await prisma.user.deleteMany();
    expect((await request(appWith(t.auth)).get("/api/auth/me").set("Cookie", cookie)).status).toBe(401);
  });

  it("cada pessoa vê só a si mesma", async () => {
    const t = makeTestAuth();
    const app = appWith(t.auth);
    const bia = await request(app).post("/api/auth/google").send({ credential: "valid-bia" });
    expect((await request(app).get("/api/auth/me").set("Cookie", sessionPair(bia))).body.user.email).toBe("bia@exemplo.com");
  });
});

describe("POST /api/auth/logout", () => {
  it("limpa o cookie e a sessão deixa de valer no navegador", async () => {
    const app = appWith();
    const login = await request(app).post("/api/auth/google").send({ credential: "valid-ana" });
    const out = await request(app).post("/api/auth/logout").set("Cookie", sessionPair(login));
    expect(out.status).toBe(200);
    const cleared = cookieOf(out);
    expect(cleared).toMatch(/^mgs_session=;/);
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(cleared).toMatch(/HttpOnly/i);
  });

  it("sair sem estar logado também dá certo", async () => {
    expect((await request(appWith()).post("/api/auth/logout")).status).toBe(200);
  });
});

describe("Carteira Viva exige login e ser a conta dona do perfil", () => {
  it("sem login: 401. Dona logada: 200. Outra conta logada: 404", async () => {
    const t = makeTestApp();
    const p = await makeProfile({ owner: ANA });

    const anon = await request(t.app).get(`/api/wallet/${p.id}`).set("Cookie", await t.asContact(p.contactId));
    expect(anon.status).toBe(401); // o cookie do contato não basta: o contato tem dono
    expect(anon.body.error).toBeTruthy();

    expect((await request(t.app).get(`/api/wallet/${p.id}`).set("Cookie", await t.userCookie(ANA))).status).toBe(200);
    expect((await request(t.app).get(`/api/wallet/${p.id}`).set("Cookie", await t.userCookie(BIA))).status).toBe(404);
  });
});

describe("o que continua aberto (não exige login)", () => {
  it("chat do dono anônimo, perfis, unidades e direitos", async () => {
    const t = makeTestApp();
    const p = await makeProfile();
    const dono = await t.asContact(p.contactId);
    for (const url of ["/api/profiles", `/api/chat/messages?profileId=${p.id}`, "/api/facilities", "/api/rights"]) {
      const res = await request(t.app).get(url).set("Cookie", dono);
      expect(res.status, url).toBe(200);
    }
  });
});
