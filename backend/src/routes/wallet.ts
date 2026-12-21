import { Router } from "express";
import { z } from "zod";
import type { PrismaClient } from "@prisma/client";
import { asyncHandler as a } from "../lib/async.js";
import { getWallet } from "../services/walletService.js";
import { requireAuth, type AuthDeps } from "../http/authRoutes.js";
import { resolveContact, type ContactContext } from "../http/contacts.js";
import { assertOwnsProfile } from "../services/profileService.js";

/** Carteira Viva: exige login e só abre perfis da própria conta ou do próprio navegador. */
export function walletRouter(prisma: PrismaClient, auth: Pick<AuthDeps, "sessions" | "users">, contacts: ContactContext["contacts"]) {
  const r = Router();
  r.get("/wallet/:profileId", requireAuth(auth), a(async (req, res) => {
    const profileId = z.string().min(1).max(64).parse(req.params.profileId);
    await assertOwnsProfile(prisma, (await resolveContact(prisma, { contacts, auth }, req)).contactId, profileId);
    res.json(await getWallet(prisma, profileId));
  }));
  return r;
}
