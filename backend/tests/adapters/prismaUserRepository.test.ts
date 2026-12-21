import { beforeEach, describe, expect, it } from "vitest";
import { PrismaUserRepository } from "../../src/adapters/prismaUserRepository.js";
import { ANA, BIA, prisma, resetDb } from "../helpers.js";

beforeEach(resetDb);
const repo = () => new PrismaUserRepository(prisma);

describe("PrismaUserRepository", () => {
  it("cria no primeiro login e reaproveita o mesmo id nos seguintes", async () => {
    const a = await repo().upsertFromGoogle(ANA);
    const again = await repo().upsertFromGoogle(ANA);
    expect(again.id).toBe(a.id);
    expect((await repo().findById(a.id))?.email).toBe("ana@exemplo.com");
    expect(await prisma.user.count()).toBe(1);
  });

  it("atualiza nome e foto quando mudam no Google, mantendo o id", async () => {
    const a = await repo().upsertFromGoogle(ANA);
    const updated = await repo().upsertFromGoogle({ ...ANA, name: "Ana Maria", picture: null });
    expect(updated).toMatchObject({ id: a.id, name: "Ana Maria", picture: null });
  });

  it("a chave é o sub do Google: se o e-mail mudar, continua sendo a mesma pessoa", async () => {
    const a = await repo().upsertFromGoogle(ANA);
    const novo = await repo().upsertFromGoogle({ ...ANA, email: "ana.nova@exemplo.com" });
    expect(novo.id).toBe(a.id);
    expect(novo.email).toBe("ana.nova@exemplo.com");
  });

  it("pessoas diferentes têm ids diferentes; id desconhecido devolve null", async () => {
    const a = await repo().upsertFromGoogle(ANA);
    const b = await repo().upsertFromGoogle(BIA);
    expect(a.id).not.toBe(b.id);
    expect(await repo().findById("nao-existe")).toBeNull();
  });
});
