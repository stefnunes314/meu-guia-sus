import { Router } from "express";
import { z } from "zod";
import type { PrismaClient } from "@prisma/client";
import { asyncHandler as a } from "../lib/async.js";
import { anonContactId, clearContactCookie, resolveContact, setContactCookie, type ContactContext } from "../http/contacts.js";
import { linkContactToUser } from "../services/accountLinkService.js";
import { AGE_GROUPS, createProfile, listProfiles } from "../services/profileService.js";

const Body = z
  .object({
    name: z.string().trim().min(1).max(40),
    relation: z.enum(["TITULAR", "DEPENDENTE"]),
    bond: z.string().trim().max(30).optional(),
    ageGroup: z.enum(AGE_GROUPS),
    neighborhood: z.string().trim().min(2).max(60),
    cep: z.string().trim().regex(/^\d{5}-?\d{3}$/).optional().or(z.literal("").transform(() => undefined)),
  })
  .refine((b) => b.relation === "TITULAR" || !!b.bond, { path: ["bond"], message: "Informe o vínculo." });

export function profilesRouter(deps: { prisma: PrismaClient } & ContactContext) {
  const r = Router();
  const { prisma } = deps;

  r.get("/profiles", a(async (req, res) => {
    const { contactId } = await resolveContact(prisma, deps, req);
    res.json({ profiles: await listProfiles(prisma, contactId) });
  }));

  r.post("/profiles", a(async (req, res) => {
    const input = Body.parse(req.body);
    const { contactId, user } = await resolveContact(prisma, deps, req);

    let owner = contactId;
    if (user && !owner) {
      // Logado, mas a conta ainda não tem contato: adota os perfis anônimos do navegador, se houver.
      const anon = await anonContactId(prisma, deps.contacts, req);
      owner = await linkContactToUser(prisma, user.id, anon);
      if (anon) clearContactCookie(res, deps.contacts);
    }

    const { profile, newContactId } = await createProfile(prisma, { contactId: owner, userId: user?.id ?? null }, input);
    // Só visitantes precisam do cookie. Quem está logado é identificado pela conta.
    if (newContactId && !user) await setContactCookie(res, deps.contacts, newContactId);
    res.status(201).json({ profile });
  }));

  return r;
}
