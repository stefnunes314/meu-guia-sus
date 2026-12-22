import { prisma } from "../src/adapters/db.js";
import { createApp } from "../src/app.js";
import { createContactDeps, type ContactDeps } from "../src/http/contacts.js";
import { unavailableModel } from "../src/lib/model.js";
import type { Geocoder } from "../src/services/geocoder.js";
/** Geocodificador que não chama serviços externos: nenhum CEP é localizado. */
export const noGeocoder: Geocoder = { async locateCep() { return null; } };
import { PrismaUserRepository } from "../src/adapters/prismaUserRepository.js";
import { createJwtSessions } from "../src/adapters/jwtSessions.js";
import { SESSION_COOKIE, type AuthDeps } from "../src/http/authRoutes.js";
import { AuthError, type GoogleIdentity, type GoogleIdentityVerifier } from "../src/use-cases/ports.js";
import type { AgentModel, ModelInput, ModelOutput } from "../src/lib/model.js";

export { prisma };

export async function resetDb() {
  // Um TRUNCATE só, com CASCADE: respeita as chaves estrangeiras e é bem mais rápido que apagar tabela por tabela.
  await prisma.$executeRaw`TRUNCATE TABLE users, contacts, profiles, messages, cases, health_record_items, facilities, geocode_cache CASCADE`;
}

/** Cria um perfil. Com `owner`, o contato já pertence à conta Google (como depois do login); sem, é anônimo (cookie). */
export async function makeProfile(
  overrides: Partial<{ name: string; relation: string; bond: string; neighborhood: string; cep: string | null; owner: GoogleIdentity; contactId: string }> = {},
) {
  let contactId = overrides.contactId;
  if (!contactId) {
    const user = overrides.owner
      ? await prisma.user.upsert({
          where: { googleSub: overrides.owner.sub },
          update: {},
          create: { googleSub: overrides.owner.sub, email: overrides.owner.email, name: overrides.owner.name, picture: overrides.owner.picture },
        })
      : null;
    const contact = await prisma.contact.create({ data: { displayName: "Contato de teste", userId: user?.id ?? null } });
    contactId = contact.id;
  }
  return prisma.profile.create({
    data: {
      contactId,
      name: overrides.name ?? "Dona Lúcia",
      relation: overrides.relation ?? "DEPENDENTE",
      bond: overrides.bond ?? "Mãe",
      ageGroup: "Idoso (60 ou mais)",
      neighborhood: overrides.neighborhood ?? "Rio do Ouro",
      cep: overrides.cep === undefined ? "24753-000" : overrides.cep,
    },
  });
}

export const modelOutput = (o: Partial<ModelOutput> = {}): ModelOutput => ({
  reply: "Entendi. Posso ajudar a achar a unidade de saúde mais perto de você.",
  priority: "VERDE",
  summary: "",
  symptoms: [],
  medications: [],
  suggestedServiceType: "NENHUM",
  ...o,
});

/** Dublê do Gemini: devolve uma saída fixa, ou falha. Guarda as chamadas para inspeção. */
export function fakeModel(result: ModelOutput | Error) {
  const calls: ModelInput[] = [];
  const model: AgentModel = {
    async respond(input) {
      calls.push(input);
      if (result instanceof Error) throw result;
      return result;
    },
  };
  return { model, calls };
}

export const uid = () => `t-${Math.random().toString(36).slice(2, 12)}`;

let cnes = 1000;
export async function makeFacility(o: Partial<{ name: string; type: string; neighborhood: string; cep: string; city: string; ibgeCode: string; lat: number; lng: number; isPublic: boolean }> = {}) {
  return prisma.facility.create({
    data: {
      cnesCode: cnes++,
      name: o.name ?? "USF Teste",
      type: o.type ?? "UBS",
      address: "Rua Teste, 10",
      neighborhood: o.neighborhood ?? "Rio do Ouro",
      cep: o.cep ?? "24753000",
      city: o.city ?? "São Gonçalo",
      ibgeCode: o.ibgeCode ?? "330490",
      lat: o.lat ?? -22.888806,
      lng: o.lng ?? -42.988861,
      isPublic: o.isPublic ?? true,
    },
  });
}

export const ANA: GoogleIdentity = { sub: "google-ana", email: "ana@exemplo.com", name: "Ana Souza", picture: "https://exemplo.com/ana.jpg" };
export const BIA: GoogleIdentity = { sub: "google-bia", email: "bia@exemplo.com", name: "Bia Lima", picture: null };

/** Autenticação de teste: o "Google" falso aceita "valid-ana" e "valid-bia" e recusa o resto. */
export function makeTestAuth(overrides: Partial<AuthDeps> = {}) {
  const identities: Record<string, GoogleIdentity> = { "valid-ana": ANA, "valid-bia": BIA };
  const verifier: GoogleIdentityVerifier = {
    async verify(credential) {
      const id = identities[credential];
      if (!id) throw new AuthError();
      return id;
    },
  };
  const users = new PrismaUserRepository(prisma);
  const sessions = createJwtSessions("segredo-de-teste-com-mais-de-32-caracteres!", 3600);
  const auth: AuthDeps = { verifier, users, sessions, cookieSecure: false, cookieSameSite: "lax", loginLimit: 1000, ...overrides };

  /** Cabeçalho Cookie de quem já fez login (sem passar pelo HTTP). */
  async function cookieFor(identity: GoogleIdentity = ANA) {
    const user = await auth.users.upsertFromGoogle(identity);
    return `${SESSION_COOKIE}=${await auth.sessions.issue(user.id)}`;
  }
  return { auth, cookieFor };
}

/**
 * App completo para testes. `asContact(contactId)` devolve o cabeçalho Cookie do navegador dono do contato,
 * e `userCookie()` o cookie de quem fez login com o Google.
 */
export function makeTestApp(opts: { model?: AgentModel; geocoder?: Geocoder; demoMode?: boolean; writeLimitPerMinute?: number; auth?: AuthDeps; frontendOrigins?: string[] } = {}) {
  const t = makeTestAuth();
  const auth = opts.auth ?? t.auth;
  const contacts: ContactDeps = createContactDeps({
    tokens: createJwtSessions("segredo-de-contato-com-mais-de-32-caracteres!", 3600, "meu-guia-sus-contact"),
    cookieSecure: false,
  });
  const app = createApp({
    prisma,
    model: opts.model ?? unavailableModel,
    geocoder: opts.geocoder ?? noGeocoder,
    auth,
    contacts,
    demoMode: opts.demoMode,
    writeLimitPerMinute: opts.writeLimitPerMinute ?? 1000,
    frontendOrigins: opts.frontendOrigins,
  });
  const asContact = async (contactId: string) => `mgs_contact=${await contacts.tokens.issue(contactId)}`;
  const userCookie = (identity?: GoogleIdentity) => t.cookieFor(identity);
  return { app, asContact, userCookie, auth, contacts };
}

export const NEW_PROFILE = { name: "Ana", relation: "TITULAR", ageGroup: "Adulto (18 a 59)", neighborhood: "Rio do Ouro", cep: "24753-000" } as const;
