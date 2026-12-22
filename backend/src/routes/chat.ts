import { Router } from "express";
import { z } from "zod";
import type { PrismaClient } from "@prisma/client";
import { asyncHandler as a } from "../lib/async.js";
import type { AgentModel } from "../lib/model.js";
import type { Geocoder } from "../services/geocoder.js";
import { handleMessage, toDto } from "../services/messageService.js";
import { resolveContact, type ContactContext } from "../http/contacts.js";
import { assertOwnsProfile } from "../services/profileService.js";


const SendBody = z.object({
  profileId: z.string().min(1).max(64),
  clientMessageId: z.string().min(8).max(80),
  text: z.string().trim().min(1, "Escreva uma mensagem.").max(1000),
});


export function chatRouter(deps: ContactContext & { prisma: PrismaClient; model: AgentModel; geocoder?: Geocoder; log?: (e: string, d?: Record<string, unknown>) => void }) {
  const r = Router();
  const { prisma } = deps;
  /** Só o dono do perfil (o navegador que o criou) conversa nele. */
  const owns = async (req: import("express").Request, profileId: string) =>
    assertOwnsProfile(prisma, (await resolveContact(prisma, deps, req)).contactId, profileId);

  r.get("/chat/messages", a(async (req, res) => {
    const profileId = z.string().min(1).max(64).parse(req.query.profileId);
    await owns(req, profileId);
    const messages = await prisma.message.findMany({ where: { profileId }, orderBy: { createdAt: "asc" }, take: 300 });
    res.json({ messages: messages.map(toDto) });
  }));

  r.post("/chat/messages", a(async (req, res) => {
    const body = SendBody.parse(req.body);
    await owns(req, body.profileId);
    res.json(await handleMessage(deps, body));
  }));


  return r;
}
