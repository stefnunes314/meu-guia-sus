/**
 * Contratos (portas) da autenticação. Os use cases dependem só destas interfaces,
 * então o Google, o armazenamento de usuários e o formato da sessão podem ser trocados sem mexer na regra.
 */

export interface GoogleIdentity {
  /** Identificador estável do usuário no Google. É a chave de verdade (o e-mail pode mudar). */
  sub: string;
  email: string;
  name: string;
  picture: string | null;
}

export interface GoogleIdentityVerifier {
  /** Valida o ID token e devolve a identidade. Lança AuthError se o token for inválido. */
  verify(credential: string): Promise<GoogleIdentity>;
}

export interface User {
  id: string;
  googleSub: string;
  email: string;
  name: string;
  picture: string | null;
  createdAt: Date;
}

/** O que o front pode ver do usuário. Nunca expõe `googleSub` nem `id`. */
export interface PublicUser {
  name: string;
  email: string;
  picture: string | null;
}

export const toPublicUser = (u: User): PublicUser => ({ name: u.name, email: u.email, picture: u.picture });

export interface UserRepository {
  findById(id: string): Promise<User | null>;
  /** Cria o usuário no primeiro login e atualiza nome e foto nos seguintes. */
  upsertFromGoogle(identity: GoogleIdentity): Promise<User>;
}

export interface SessionTokens {
  /** Gera o token de sessão (assinado, com expiração) para o usuário. */
  issue(userId: string): Promise<string>;
  /** Devolve o id do usuário se o token for válido e não tiver expirado. */
  verify(token: string): Promise<{ userId: string } | null>;
  readonly ttlSeconds: number;
}

/** Falha de autenticação. `status` é lido pelo tratador de erros central. */
export class AuthError extends Error {
  status = 401;
  constructor(message = "Não foi possível confirmar seu login com o Google. Tente de novo.") {
    super(message);
  }
}

/** O servidor não tem GOOGLE_CLIENT_ID. Não é culpa de quem tenta entrar. */
export class AuthConfigError extends Error {
  status = 503;
  constructor() {
    super("O login com Google não está disponível agora.");
  }
}
