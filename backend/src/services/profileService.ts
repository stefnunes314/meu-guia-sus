import { randomUUID } from "node:crypto";
import type { PrismaClient, Profile } from "@prisma/client";
import { assertUuid } from "../lib/ids.js";
import { HttpError } from "../lib/httpError.js";

export const AGE_GROUPS = ["Criança (0 a 11)", "Adolescente (12 a 17)", "Adulto (18 a 59)", "Idoso (60 ou mais)"] as const;
export const MAX_PROFILES_PER_CONTACT = 10;

export const WELCOME =
  "Oi! Eu sou a agente comunitária digital. Posso ajudar a achar unidades do SUS, organizar cuidados e tirar dúvidas. Como posso ajudar hoje?";

export interface NewProfile {
  name: string;
  relation: "TITULAR" | "DEPENDENTE";
  bond?: string;
  ageGroup: (typeof AGE_GROUPS)[number];
  neighborhood: string;
  cep?: string;
}

export const toProfileDto = (p: Profile) => ({
  id: p.id,
  name: p.name,
  relation: p.relation,
  bond: p.bond ?? undefined,
  ageGroup: p.ageGroup,
  neighborhood: p.neighborhood,
  cep: p.cep,
});

export async function listProfiles(prisma: PrismaClient, contactId: string | null) {
  if (!contactId) return [];
  const rows = await prisma.profile.findMany({ where: { contactId }, orderBy: { createdAt: "asc" } });
  return rows.map(toProfileDto);
}

/**
 * Cria um perfil. Se ainda não há contato (primeiro uso do navegador), cria também o contato.
 * Devolve `newContactId` quando isso aconteceu, para o chamador gravar o cookie.
 */
export async function createProfile(prisma: PrismaClient, who: { contactId: string | null; userId: string | null }, input: NewProfile) {
  let newContactId: string | undefined;
  let owner = who.contactId;

  if (owner) {
    const mine = await prisma.profile.findMany({ where: { contactId: owner }, select: { relation: true } });
    if (mine.length >= MAX_PROFILES_PER_CONTACT) throw new HttpError(409, `Você já tem ${MAX_PROFILES_PER_CONTACT} perfis, que é o limite.`);
    if (input.relation === "TITULAR" && mine.some((p) => p.relation === "TITULAR")) {
      throw new HttpError(409, "Você já tem um perfil titular. Cadastre as outras pessoas como dependentes.");
    }
  } else {
    owner = newContactId = randomUUID();
  }

  const profile = await prisma.$transaction(async (tx) => {
    if (newContactId) {
      await tx.contact.create({ data: { id: newContactId, displayName: who.userId ? "Conta Google" : "Visitante", userId: who.userId } });
    }
    const p = await tx.profile.create({
      data: {
        contactId: owner!,
        name: input.name,
        relation: input.relation,
        bond: input.relation === "DEPENDENTE" ? input.bond || "Outro" : null,
        ageGroup: input.ageGroup,
        neighborhood: input.neighborhood,
        cep: input.cep || null,
      },
    });
    await tx.message.create({ data: { profileId: p.id, author: "AGENTE", text: WELCOME } });
    return p;
  });

  return { profile: toProfileDto(profile), newContactId };
}

/** O perfil precisa ser do contato do navegador. Para qualquer outro caso, responde "não encontrado" (não revela que o perfil existe). */
export async function assertOwnsProfile(prisma: PrismaClient, contactId: string | null, profileId: string) {
  assertUuid(profileId, "Perfil não encontrado.");
  const profile = contactId ? await prisma.profile.findFirst({ where: { id: profileId, contactId }, select: { id: true } }) : null;
  if (!profile) throw new HttpError(404, "Perfil não encontrado.");
}
