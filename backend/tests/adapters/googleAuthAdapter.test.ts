import { describe, expect, it, vi } from "vitest";
import type { OAuth2Client } from "google-auth-library";
import { createGoogleVerifier } from "../../src/adapters/googleAuthAdapter.js";
import { AuthConfigError, AuthError } from "../../src/use-cases/ports.js";

const CLIENT_ID = "meu-client-id.apps.googleusercontent.com";

function fakeClient(payload: Record<string, unknown> | undefined | Error) {
  const verifyIdToken = vi.fn(async (_opts: { idToken: string; audience?: string }) => {
    if (payload instanceof Error) throw payload;
    return { getPayload: () => payload };
  });
  return { client: { verifyIdToken } as unknown as Pick<OAuth2Client, "verifyIdToken">, verifyIdToken };
}

const valid = { sub: "123", email: "ana@exemplo.com", email_verified: true, name: "Ana Souza", picture: "https://x/y.jpg" };

describe("createGoogleVerifier", () => {
  it("confere o audience com o GOOGLE_CLIENT_ID e devolve email, nome e foto", async () => {
    const { client, verifyIdToken } = fakeClient(valid);
    const id = await createGoogleVerifier(CLIENT_ID, client).verify("token-do-google");
    expect(verifyIdToken).toHaveBeenCalledWith({ idToken: "token-do-google", audience: CLIENT_ID });
    expect(id).toEqual({ sub: "123", email: "ana@exemplo.com", name: "Ana Souza", picture: "https://x/y.jpg" });
  });

  it("sem foto, devolve picture null; sem nome, usa a parte local do e-mail", async () => {
    const { client } = fakeClient({ ...valid, picture: undefined, name: undefined });
    expect(await createGoogleVerifier(CLIENT_ID, client).verify("t")).toMatchObject({ picture: null, name: "ana" });
  });

  it("recusa token inválido ou de outro app (a biblioteca lança)", async () => {
    const { client } = fakeClient(new Error("Wrong recipient, payload audience != requiredAudience"));
    await expect(createGoogleVerifier(CLIENT_ID, client).verify("t")).rejects.toBeInstanceOf(AuthError);
  });

  it.each([
    ["e-mail não verificado", { ...valid, email_verified: false }],
    ["sem e-mail", { ...valid, email: undefined }],
    ["sem sub", { ...valid, sub: undefined }],
    ["sem payload", undefined],
  ])("recusa: %s", async (_n, payload) => {
    const { client } = fakeClient(payload as Record<string, unknown> | undefined);
    await expect(createGoogleVerifier(CLIENT_ID, client).verify("t")).rejects.toBeInstanceOf(AuthError);
  });

  it("sem GOOGLE_CLIENT_ID configurado, falha como erro de configuração e nem chama o Google", async () => {
    const { client, verifyIdToken } = fakeClient(valid);
    await expect(createGoogleVerifier("", client).verify("t")).rejects.toBeInstanceOf(AuthConfigError);
    expect(verifyIdToken).not.toHaveBeenCalled();
  });
});
