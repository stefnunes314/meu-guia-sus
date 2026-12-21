import { describe, expect, it } from "vitest";
import { SignJWT } from "jose";
import { createJwtSessions } from "../../src/adapters/jwtSessions.js";

const SECRET = "um-segredo-bem-longo-com-mais-de-32-caracteres";

describe("createJwtSessions", () => {
  it("emite e valida um token com o id do usuário", async () => {
    const s = createJwtSessions(SECRET, 60);
    expect(await s.verify(await s.issue("user-1"))).toEqual({ userId: "user-1" });
  });

  it("não carrega dado pessoal no token", async () => {
    const token = await createJwtSessions(SECRET, 60).issue("user-1");
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
    expect(Object.keys(payload).sort()).toEqual(["aud", "exp", "iat", "iss", "sub"]);
  });

  it("recusa token expirado", async () => {
    const s = createJwtSessions(SECRET, 1);
    const token = await s.issue("user-1");
    await new Promise((r) => setTimeout(r, 2100));
    expect(await s.verify(token)).toBeNull();
  });

  it("recusa token adulterado, assinado com outro segredo ou lixo", async () => {
    const s = createJwtSessions(SECRET, 60);
    const token = await s.issue("user-1");
    const [h, , sig] = token.split(".");
    const forged = `${h}.${Buffer.from(JSON.stringify({ sub: "admin", iss: "meu-guia-sus", aud: "meu-guia-sus-web", exp: 9999999999 })).toString("base64url")}.${sig}`;
    expect(await s.verify(forged)).toBeNull();
    expect(await createJwtSessions("outro-segredo-tambem-com-mais-de-32-caracteres", 60).verify(token)).toBeNull();
    expect(await s.verify("isto-nao-e-um-jwt")).toBeNull();
    expect(await s.verify("")).toBeNull();
  });

  it("recusa token de outro emissor ou público, mesmo com a assinatura certa", async () => {
    const key = new TextEncoder().encode(SECRET);
    const alheio = await new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject("u").setIssuer("outro").setAudience("meu-guia-sus-web").setExpirationTime("1m").sign(key);
    expect(await createJwtSessions(SECRET, 60).verify(alheio)).toBeNull();
  });

  it("recusa token sem assinatura (alg none)", async () => {
    const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const none = `${enc({ alg: "none", typ: "JWT" })}.${enc({ sub: "u", iss: "meu-guia-sus", aud: "meu-guia-sus-web", exp: 9999999999 })}.`;
    expect(await createJwtSessions(SECRET, 60).verify(none)).toBeNull();
  });

  it("token de um público (login) não vale em outro (contato), mesmo com o mesmo segredo", async () => {
    const login = createJwtSessions(SECRET, 60);
    const contato = createJwtSessions(SECRET, 60, "meu-guia-sus-contact");
    expect(await contato.verify(await login.issue("x"))).toBeNull();
    expect(await login.verify(await contato.issue("x"))).toBeNull();
    expect(await contato.verify(await contato.issue("x"))).toEqual({ userId: "x" });
  });

  it("exige segredo com pelo menos 32 caracteres", () => {
    expect(() => createJwtSessions("curto", 60)).toThrow(/32/);
    expect(() => createJwtSessions("", 60)).toThrow();
  });
});
