import type { PrismaClient } from "@prisma/client";
import { assertUuid } from "../lib/ids.js";
import { HttpError } from "../lib/httpError.js";

const KIND_BY_AUTHOR: Record<string, string> = {
  CIDADAO: "CONVERSA",
};

/** Carteira Viva: resumo consolidado de um perfil, montado a partir das conversas. */
export async function getWallet(prisma: PrismaClient, profileId: string) {
  assertUuid(profileId, "Perfil não encontrado.");
  const profile = await prisma.profile.findUnique({ where: { id: profileId } });
  if (!profile) throw new HttpError(404, "Perfil não encontrado.");

  const [items, messages, cases] = await Promise.all([
    prisma.healthRecordItem.findMany({ where: { profileId }, orderBy: { lastReportedAt: "desc" } }),
    prisma.message.findMany({ where: { profileId, author: { not: "AGENTE" } }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.case.findMany({ where: { profileId }, orderBy: [{ priorityRank: "asc" }, { reportedAt: "desc" }] }),
  ]);

  const toItem = (i: (typeof items)[number]) => ({ id: i.id, label: i.label, lastReportedAt: i.lastReportedAt.toISOString() });
  const active = cases.filter((c) => c.status !== "RESOLVIDO");

  const timeline = [
    ...messages.map((m) => ({
      id: m.id,
      kind: KIND_BY_AUTHOR[m.author] ?? "CONVERSA",
      text: m.text,
      priority: m.priority,
      createdAt: m.createdAt.toISOString(),
    })),
    ...cases.map((c) => ({ id: `a-${c.id}`, kind: "ALERTA", text: c.summary, priority: c.priority, createdAt: c.reportedAt.toISOString() })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    profile: {
      id: profile.id,
      name: profile.name,
      relation: profile.relation,
      bond: profile.bond ?? undefined,
      ageGroup: profile.ageGroup,
      neighborhood: profile.neighborhood,
      cep: profile.cep,
    },
    activeAlerts: active.map((c) => ({ id: c.id, priority: c.priority, summary: c.summary })),
    conditions: items.filter((i) => i.kind === "CONDICAO_SINTOMA").map(toItem),
    medications: items.filter((i) => i.kind === "MEDICAMENTO_CUIDADO").map(toItem),
    timeline,
  };
}
