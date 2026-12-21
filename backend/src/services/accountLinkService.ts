import type { PrismaClient } from "@prisma/client";
import { MAX_PROFILES_PER_CONTACT } from "./profileService.js";

/**
 * Liga os perfis criados antes do login à conta Google. Devolve o contato da conta, ou null se ela ainda não tem perfis.
 *
 * - Conta sem contato + navegador com perfis anônimos: a conta "adota" esse contato.
 * - Conta com contato + navegador com perfis anônimos: os perfis são movidos para o contato da conta.
 *   Se os dois lados têm titular, o que veio do navegador vira dependente (vínculo "Outro"), e o limite de perfis é respeitado.
 * - Contato do navegador que já pertence a outra conta (computador compartilhado): é ignorado.
 */
export async function linkContactToUser(prisma: PrismaClient, userId: string, anonContactId: string | null): Promise<string | null> {
  return prisma.$transaction(async (tx) => {
    const mine = await tx.contact.findUnique({ where: { userId }, include: { profiles: { orderBy: { createdAt: "asc" } } } });
    const anon =
      anonContactId && anonContactId !== mine?.id
        ? await tx.contact.findUnique({ where: { id: anonContactId }, include: { profiles: { orderBy: { createdAt: "asc" } } } })
        : null;

    // Sem contato anônimo, ou ele já é de alguém: nada a ligar.
    if (!anon || anon.userId) return mine?.id ?? null;

    if (!mine) {
      await tx.contact.update({ where: { id: anon.id }, data: { userId, displayName: "Conta Google" } });
      return anon.id;
    }

    let room = MAX_PROFILES_PER_CONTACT - mine.profiles.length;
    let hasTitular = mine.profiles.some((p) => p.relation === "TITULAR");
    let movedAll = true;

    for (const p of anon.profiles) {
      if (room <= 0) {
        movedAll = false;
        break;
      }
      const demote = p.relation === "TITULAR" && hasTitular;
      if (p.relation === "TITULAR" && !hasTitular) hasTitular = true;
      await tx.profile.update({
        where: { id: p.id },
        data: { contactId: mine.id, ...(demote ? { relation: "DEPENDENTE", bond: "Outro" } : {}) },
      });
      room--;
    }
    // O contato anônimo só é apagado se ficou vazio. Perfis que não couberam continuam acessíveis por ele.
    if (movedAll) await tx.contact.delete({ where: { id: anon.id } });
    return mine.id;
  });
}
