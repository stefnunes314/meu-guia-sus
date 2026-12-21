import type { PrismaClient } from "@prisma/client";
import { isUuid } from "../lib/ids.js";
import type { GoogleIdentity, User, UserRepository } from "../use-cases/ports.js";

/** Usuários no banco: sobrevivem a reinícios e permitem ligar a conta aos perfis. */
export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string): Promise<User | null> {
    // O banco só guarda UUID. Qualquer outro texto não pode ser de ninguém (e não deve virar erro de tipo no Postgres).
    if (!isUuid(id)) return null;
    return this.prisma.user.findUnique({ where: { id } });
  }

  upsertFromGoogle(identity: GoogleIdentity): Promise<User> {
    const data = { email: identity.email, name: identity.name, picture: identity.picture };
    return this.prisma.user.upsert({
      where: { googleSub: identity.sub },
      create: { googleSub: identity.sub, ...data },
      update: data, // nome e foto acompanham o que está no Google
    });
  }
}
