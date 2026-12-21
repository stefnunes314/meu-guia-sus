import { randomBytes } from "node:crypto";
import { Router, type CookieOptions, type NextFunction, type Request, type RequestHandler, type Response } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { createGoogleVerifier } from "../adapters/googleAuthAdapter.js";
import type { PrismaClient } from "@prisma/client";
import { PrismaUserRepository } from "../adapters/prismaUserRepository.js";
import { createJwtSessions } from "../adapters/jwtSessions.js";
import { config } from "../lib/config.js";
import { readCookie } from "../lib/cookies.js";
import { authenticateWithGoogle } from "../use-cases/authenticateWithGoogle.js";
import { getSessionUser } from "../use-cases/getSessionUser.js";
import { toPublicUser, type GoogleIdentityVerifier, type SessionTokens, type User, type UserRepository } from "../use-cases/ports.js";

export const SESSION_COOKIE = "mgs_session";

export interface AuthDeps {
  verifier: GoogleIdentityVerifier;
  users: UserRepository;
  sessions: SessionTokens;
  /** Cookie `Secure` (só enviado por HTTPS). Ligado em produção. */
  cookieSecure: boolean;
  cookieSameSite: "lax" | "none";
  /** Tentativas de login por IP a cada 15 minutos. */
  loginLimit?: number;
}

/** Monta as dependências reais a partir da configuração. É aqui que se troca o repositório de usuários. */
export function createAuthDeps(prisma: PrismaClient, overrides: Partial<AuthDeps> = {}): AuthDeps {
  // Em produção o segredo é obrigatório (createJwtSessions recusa um vazio). Fora dela, um aleatório por processo.
  const secret = config.sessionSecret || (config.isProduction ? "" : randomBytes(32).toString("hex"));
  return {
    verifier: createGoogleVerifier(config.googleClientId),
    users: new PrismaUserRepository(prisma),
    sessions: createJwtSessions(secret, config.sessionTtlSeconds),
    cookieSecure: config.cookieSecure,
    cookieSameSite: config.cookieSameSite,
    ...overrides,
  };
}

const Body = z.object({ credential: z.string().min(1) });

const cookieOptions = (deps: AuthDeps): CookieOptions => ({
  httpOnly: true, // o JavaScript do navegador não consegue ler o cookie
  sameSite: deps.cookieSameSite,
  secure: deps.cookieSecure,
  path: "/",
});

/** Lê o cookie de sessão de login. */
export const readSessionCookie = (req: Request) => readCookie(req, SESSION_COOKIE);

const handler = (fn: (req: Request, res: Response) => Promise<void>): RequestHandler => (req, res, next: NextFunction) => {
  fn(req, res).catch(next);
};

export interface AuthHooks {
  /** Roda depois de o Google confirmar o login e antes de a sessão ser entregue. É onde os perfis do navegador são ligados à conta. */
  afterLogin?: (ctx: { userId: string; req: Request; res: Response }) => Promise<void>;
}

export function authRouter(deps: AuthDeps, hooks: AuthHooks = {}) {
  const r = Router();

  const loginLimiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: deps.loginLimit ?? 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Muitas tentativas de login. Aguarde alguns minutos e tente de novo." },
  });

  r.post("/auth/google", loginLimiter, handler(async (req, res) => {
    const { credential } = Body.parse(req.body);
    const { user, userId, sessionToken } = await authenticateWithGoogle(deps, credential);
    await hooks.afterLogin?.({ userId, req, res });
    res.cookie(SESSION_COOKIE, sessionToken, { ...cookieOptions(deps), maxAge: deps.sessions.ttlSeconds * 1000 });
    res.json({ ok: true, user });
  }));

  r.get("/auth/me", handler(async (req, res) => {
    const user = await getSessionUser(deps, readSessionCookie(req));
    if (!user) {
      res.status(401).json({ error: "Você não está logado." });
      return;
    }
    res.json({ ok: true, user: toPublicUser(user) });
  }));

  r.post("/auth/logout", (_req, res) => {
    res.clearCookie(SESSION_COOKIE, cookieOptions(deps));
    res.json({ ok: true });
  });

  return r;
}

declare module "express-serve-static-core" {
  interface Request {
    user?: User;
  }
}

/** Barra a rota se não houver sessão válida. */
export function requireAuth(deps: Pick<AuthDeps, "sessions" | "users">): RequestHandler {
  return (req, res, next) => {
    getSessionUser(deps, readSessionCookie(req))
      .then((user) => {
        if (!user) {
          res.status(401).json({ error: "Entre com sua conta para ver isso." });
          return;
        }
        req.user = user;
        next();
      })
      .catch(next);
  };
}
