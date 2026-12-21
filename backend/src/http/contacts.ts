import { randomBytes } from "node:crypto";
import type { CookieOptions, Request, Response } from "express";
import type { PrismaClient } from "@prisma/client";
import { createJwtSessions } from "../adapters/jwtSessions.js";
import { config } from "../lib/config.js";
import { readCookie } from "../lib/cookies.js";
import { isUuid } from "../lib/ids.js";
import { getSessionUser } from "../use-cases/getSessionUser.js";
import type { SessionTokens, User } from "../use-cases/ports.js";
import { readSessionCookie, type AuthDeps } from "./authRoutes.js";

export const CONTACT_COOKIE = "mgs_contact";
const ONE_YEAR = 365 * 24 * 3600;
const AUDIENCE = "meu-guia-sus-contact";

export interface ContactDeps {
  /** Token assinado que prova qual contato (navegador) está falando. Público diferente do token de login. */
  tokens: SessionTokens;
  cookieSecure: boolean;
  cookieSameSite: "lax" | "none";
}

export function createContactDeps(overrides: Partial<ContactDeps> = {}): ContactDeps {
  const secret = config.sessionSecret || (config.isProduction ? "" : randomBytes(32).toString("hex"));
  return { tokens: createJwtSessions(secret, ONE_YEAR, AUDIENCE), cookieSecure: config.cookieSecure, cookieSameSite: config.cookieSameSite, ...overrides };
}

const cookieOptions = (deps: ContactDeps): CookieOptions => ({ httpOnly: true, sameSite: deps.cookieSameSite, secure: deps.cookieSecure, path: "/" });

export async function setContactCookie(res: Response, deps: ContactDeps, contactId: string) {
  res.cookie(CONTACT_COOKIE, await deps.tokens.issue(contactId), { ...cookieOptions(deps), maxAge: ONE_YEAR * 1000 });
}

export function clearContactCookie(res: Response, deps: ContactDeps) {
  res.clearCookie(CONTACT_COOKIE, cookieOptions(deps));
}

/** Contato anônimo do navegador: cookie válido, contato existente e ainda sem dono (sem conta Google). */
export async function anonContactId(prisma: PrismaClient, deps: ContactDeps, req: Request): Promise<string | null> {
  const token = readCookie(req, CONTACT_COOKIE);
  if (!token) return null;
  const session = await deps.tokens.verify(token);
  if (!session || !isUuid(session.userId)) return null;
  const contact = await prisma.contact.findUnique({ where: { id: session.userId }, select: { id: true, userId: true } });
  return contact && !contact.userId ? contact.id : null;
}

export interface ContactContext {
  contacts: ContactDeps;
  auth: Pick<AuthDeps, "sessions" | "users">;
}

/**
 * Quem está falando e de quem são os perfis dele.
 * - Logado: o contato da conta, de qualquer navegador.
 * - Anônimo: o contato do cookie, desde que ainda não pertença a uma conta.
 * Um contato que já tem dono nunca vale só pelo cookie: depois de sair, o navegador não acessa mais aqueles perfis.
 */
export async function resolveContact(
  prisma: PrismaClient,
  ctx: ContactContext,
  req: Request,
): Promise<{ contactId: string | null; user: User | null }> {
  const user = await getSessionUser(ctx.auth, readSessionCookie(req));
  if (user) {
    const mine = await prisma.contact.findUnique({ where: { userId: user.id }, select: { id: true } });
    return { contactId: mine?.id ?? null, user };
  }
  return { contactId: await anonContactId(prisma, ctx.contacts, req), user: null };
}
