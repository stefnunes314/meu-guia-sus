import { jwtVerify, SignJWT } from "jose";
import type { SessionTokens } from "../use-cases/ports.js";

const ISSUER = "meu-guia-sus";
const DEFAULT_AUDIENCE = "meu-guia-sus-web";

/** Sessão como JWT assinado (HS256) com expiração. O token só carrega o id do usuário, nada de dado pessoal. */
export function createJwtSessions(secret: string, ttlSeconds: number, audience = DEFAULT_AUDIENCE): SessionTokens {
  if (secret.length < 32) throw new Error("SESSION_SECRET precisa ter pelo menos 32 caracteres.");
  const key = new TextEncoder().encode(secret);

  return {
    ttlSeconds,

    async issue(userId) {
      return new SignJWT({})
        .setProtectedHeader({ alg: "HS256" })
        .setSubject(userId)
        .setIssuer(ISSUER)
        .setAudience(audience)
        .setIssuedAt()
        .setExpirationTime(`${ttlSeconds}s`)
        .sign(key);
    },

    async verify(token) {
      try {
        // Fixar o algoritmo evita aceitar tokens "alg: none" ou trocados.
        const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"], issuer: ISSUER, audience });
        return typeof payload.sub === "string" ? { userId: payload.sub } : null;
      } catch {
        return null;
      }
    },
  };
}
