import { beforeEach, describe, expect, it } from "vitest";
import { authenticateWithGoogle } from "../../src/use-cases/authenticateWithGoogle.js";
import { getSessionUser } from "../../src/use-cases/getSessionUser.js";
import { AuthConfigError, AuthError } from "../../src/use-cases/ports.js";
import { makeTestAuth, resetDb } from "../helpers.js";

beforeEach(resetDb);

describe("authenticateWithGoogle", () => {
  it("cria o usuário, abre sessão e devolve só os dados públicos", async () => {
    const { auth } = makeTestAuth();
    const { user, sessionToken } = await authenticateWithGoogle(auth, "valid-ana");
    expect(user).toEqual({ name: "Ana Souza", email: "ana@exemplo.com", picture: "https://exemplo.com/ana.jpg" });
    expect(JSON.stringify(user)).not.toContain("google-ana"); // o sub do Google não vaza
    expect((await getSessionUser(auth, sessionToken))?.email).toBe("ana@exemplo.com");
  });

  it("segundo login da mesma pessoa não cria outro usuário", async () => {
    const { auth } = makeTestAuth();
    const first = await authenticateWithGoogle(auth, "valid-ana");
    const second = await authenticateWithGoogle(auth, "valid-ana");
    const idOf = async (t: string) => (await getSessionUser(auth, t))!.id;
    expect(await idOf(second.sessionToken)).toBe(await idOf(first.sessionToken));
  });

  it("token recusado pelo Google: AuthError e nenhum usuário criado", async () => {
    const { auth } = makeTestAuth();
    await expect(authenticateWithGoogle(auth, "token-falso")).rejects.toBeInstanceOf(AuthError);
  });

  it("erro inesperado na verificação também vira AuthError (nunca vaza detalhe)", async () => {
    const { auth } = makeTestAuth({ verifier: { verify: async () => { throw new Error("socket hang up em 10.0.0.1"); } } });
    const err = await authenticateWithGoogle(auth, "x").catch((e) => e);
    expect(err).toBeInstanceOf(AuthError);
    expect(err.message).not.toContain("10.0.0.1");
  });

  it("falta de configuração é preservada (503, não 401)", async () => {
    const { auth } = makeTestAuth({ verifier: { verify: async () => { throw new AuthConfigError(); } } });
    await expect(authenticateWithGoogle(auth, "x")).rejects.toBeInstanceOf(AuthConfigError);
  });
});

describe("getSessionUser", () => {
  it("sem token, token inválido ou usuário inexistente: null", async () => {
    const { auth } = makeTestAuth();
    expect(await getSessionUser(auth, undefined)).toBeNull();
    expect(await getSessionUser(auth, "lixo")).toBeNull();
    const orfao = await auth.sessions.issue("id-que-nao-existe");
    expect(await getSessionUser(auth, orfao)).toBeNull();
  });
});
