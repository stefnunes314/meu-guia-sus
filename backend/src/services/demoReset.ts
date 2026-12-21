import type { PrismaClient } from "@prisma/client";

/**
 * Volta a demonstração ao estado inicial: apaga contas, perfis, conversas, alertas e carteira.
 * NÃO apaga as unidades do CNES. Quem estava usando precisa criar o perfil de novo.
 */
export async function resetDemo(prisma: PrismaClient) {

  await prisma.$transaction([
    prisma.healthRecordItem.deleteMany(),
    prisma.case.deleteMany(),
    prisma.message.deleteMany(),
    prisma.profile.deleteMany(),
    prisma.contact.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}
