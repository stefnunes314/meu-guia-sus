import { beforeEach, describe, expect, it } from "vitest";
import { linkContactToUser } from "../../src/services/accountLinkService.js";
import { ANA, BIA, makeProfile, prisma, resetDb } from "../helpers.js";

beforeEach(resetDb);

const userOf = (id = ANA) =>
  prisma.user.upsert({
    where: { googleSub: id.sub },
    update: {},
    create: { googleSub: id.sub, email: id.email, name: id.name, picture: id.picture },
  });
const profilesOf = (contactId: string) => prisma.profile.findMany({ where: { contactId }, orderBy: { createdAt: "asc" } });

describe("linkContactToUser", () => {
  it("conta sem contato adota o contato anônimo do navegador", async () => {
    const user = await userOf();
    const anon = await makeProfile({ name: "Criado antes do login", relation: "TITULAR" });
    const contactId = await linkContactToUser(prisma, user.id, anon.contactId);
    expect(contactId).toBe(anon.contactId);
    expect((await prisma.contact.findUniqueOrThrow({ where: { id: anon.contactId } })).userId).toBe(user.id);
    expect(await prisma.profile.count()).toBe(1); // nada foi copiado nem perdido
  });

  it("conta que já tem contato recebe os perfis do navegador, e o contato anônimo vazio some", async () => {
    const user = await userOf();
    const dela = await makeProfile({ owner: ANA, name: "Já na conta", relation: "DEPENDENTE" });
    const anon = await makeProfile({ name: "Do navegador", relation: "DEPENDENTE" });

    expect(await linkContactToUser(prisma, user.id, anon.contactId)).toBe(dela.contactId);
    expect((await profilesOf(dela.contactId)).map((p) => p.name)).toEqual(["Já na conta", "Do navegador"]);
    expect(await prisma.contact.findUnique({ where: { id: anon.contactId } })).toBeNull();
  });

  it("dois titulares: o que veio do navegador vira dependente 'Outro'", async () => {
    const user = await userOf();
    const dela = await makeProfile({ owner: ANA, name: "Titular da conta", relation: "TITULAR" });
    const anon = await makeProfile({ name: "Titular do navegador", relation: "TITULAR" });
    await linkContactToUser(prisma, user.id, anon.contactId);
    const all = await profilesOf(dela.contactId);
    expect(all.filter((p) => p.relation === "TITULAR").map((p) => p.name)).toEqual(["Titular da conta"]);
    expect(all.find((p) => p.name === "Titular do navegador")).toMatchObject({ relation: "DEPENDENTE", bond: "Outro" });
  });

  it("respeita o limite de 10 perfis: o que não couber continua no contato anônimo", async () => {
    const user = await userOf();
    const dela = await makeProfile({ owner: ANA, name: "p0", relation: "DEPENDENTE" });
    for (let i = 1; i < 8; i++) await makeProfile({ contactId: dela.contactId, name: `p${i}`, relation: "DEPENDENTE" });
    const anon = await makeProfile({ name: "n0", relation: "DEPENDENTE" });
    for (let i = 1; i < 5; i++) await makeProfile({ contactId: anon.contactId, name: `n${i}`, relation: "DEPENDENTE" });

    await linkContactToUser(prisma, user.id, anon.contactId);
    expect(await prisma.profile.count({ where: { contactId: dela.contactId } })).toBe(10);
    expect(await prisma.profile.count({ where: { contactId: anon.contactId } })).toBe(3); // sobraram, não foram apagados
    expect(await prisma.contact.findUnique({ where: { id: anon.contactId } })).not.toBeNull();
  });

  it("contato do navegador que já é de outra conta (computador compartilhado) é ignorado", async () => {
    const ana = await userOf(ANA);
    const bia = await userOf(BIA);
    const daBia = await makeProfile({ owner: BIA, name: "Perfil da Bia" });
    expect(await linkContactToUser(prisma, ana.id, daBia.contactId)).toBeNull();
    expect((await prisma.contact.findUniqueOrThrow({ where: { id: daBia.contactId } })).userId).toBe(bia.id);
    expect(await prisma.contact.findUnique({ where: { userId: ana.id } })).toBeNull();
  });

  it("sem contato anônimo: devolve o contato da conta, ou null se ela não tem", async () => {
    const user = await userOf();
    expect(await linkContactToUser(prisma, user.id, null)).toBeNull();
    const dela = await makeProfile({ owner: ANA });
    expect(await linkContactToUser(prisma, user.id, null)).toBe(dela.contactId);
  });

  it("é idempotente: repetir não duplica nem apaga nada", async () => {
    const user = await userOf();
    const anon = await makeProfile({ name: "Único", relation: "TITULAR" });
    await linkContactToUser(prisma, user.id, anon.contactId);
    await linkContactToUser(prisma, user.id, anon.contactId); // o mesmo contato, agora da conta
    expect(await prisma.profile.count()).toBe(1);
    expect(await prisma.contact.count()).toBe(1);
  });
});
