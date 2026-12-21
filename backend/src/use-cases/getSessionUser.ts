import { isUuid } from "../lib/ids.js";
import type { SessionTokens, User, UserRepository } from "./ports.js";

/** Devolve o usuário da sessão, ou null se o token faltar, for inválido, tiver expirado ou o usuário não existir mais. */
export async function getSessionUser(
  { sessions, users }: { sessions: SessionTokens; users: UserRepository },
  token: string | undefined,
): Promise<User | null> {
  if (!token) return null;
  const session = await sessions.verify(token);
  // O id do usuário é UUID. Qualquer outra coisa no token não corresponde a ninguém.
  if (!session || !isUuid(session.userId)) return null;
  return users.findById(session.userId);
}
