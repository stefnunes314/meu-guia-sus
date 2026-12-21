import {
  AuthConfigError,
  AuthError,
  toPublicUser,
  type GoogleIdentityVerifier,
  type PublicUser,
  type SessionTokens,
  type UserRepository,
} from "./ports.js";

export interface AuthenticateDeps {
  verifier: GoogleIdentityVerifier;
  users: UserRepository;
  sessions: SessionTokens;
}

/** Login: confere o ID token do Google, cria ou atualiza o usuário e abre uma sessão. */
export async function authenticateWithGoogle(
  { verifier, users, sessions }: AuthenticateDeps,
  credential: string,
): Promise<{ user: PublicUser; userId: string; sessionToken: string }> {
  let identity;
  try {
    identity = await verifier.verify(credential);
  } catch (e) {
    if (e instanceof AuthConfigError || e instanceof AuthError) throw e;
    throw new AuthError(); // qualquer outra falha na verificação é tratada como token inválido
  }

  const user = await users.upsertFromGoogle(identity);
  const sessionToken = await sessions.issue(user.id);
  return { user: toPublicUser(user), userId: user.id, sessionToken };
}
