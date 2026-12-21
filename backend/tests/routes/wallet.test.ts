import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { isUuid } from "../../src/lib/ids.js";
import { ANA, makeProfile, makeTestApp, prisma, resetDb } from "../helpers.js";

beforeEach(resetDb);
const ctx = makeTestApp();
/** Carteira de um perfil, pedida pela conta Google que é dona dele (o contato do perfil passa a ser dela). */
const wallet = async (profileId: string) => {
  const profile = isUuid(profileId) ? await prisma.profile.findUnique({ where: { id: profileId } }) : null;
  const cookie = await ctx.userCookie(ANA); // garante o usuário no banco
  if (profile) {
    const user = await prisma.user.findUniqueOrThrow({ where: { googleSub: ANA.sub } });
    await prisma.contact.updateMany({ where: { userId: user.id, NOT: { id: profile.contactId } }, data: { userId: null } });
    await prisma.contact.update({ where: { id: profile.contactId }, data: { userId: user.id } });
  }
  return request(ctx.app).get(`/api/wallet/${profileId}`).set("Cookie", cookie);
};

let t = 0;
const at = () => new Date(Date.UTC(2026, 11, 20, 12, 0, t++)); // cada chamada é um segundo depois

async function makeCase(profileId: string, priority: "VERMELHO" | "AMARELO" | "VERDE", extra: Partial<{ status: string; summary: string; reportedAt: Date }> = {}) {
  const rank = { VERMELHO: 0, AMARELO: 1, VERDE: 2 }[priority];
  return prisma.case.create({
    data: { profileId, priority, priorityRank: rank, neighborhood: "Rio do Ouro", summary: extra.summary ?? `caso ${priority}`, status: extra.status ?? "ABERTO", reportedAt: extra.reportedAt ?? at() },
  });
}

describe("GET /api/wallet/:profileId", () => {
  it("consolida condições, medicamentos, alertas e linha do tempo", async () => {
    const p = await makeProfile();
    await prisma.healthRecordItem.createMany({
      data: [
        { profileId: p.id, kind: "CONDICAO_SINTOMA", label: "pressão alta" },
        { profileId: p.id, kind: "MEDICAMENTO_CUIDADO", label: "Losartana" },
      ],
    });
    await prisma.message.create({ data: { profileId: p.id, author: "CIDADAO", text: "acabou o remédio", createdAt: new Date("2026-12-20T10:00:00Z") } });
    await prisma.message.create({ data: { profileId: p.id, author: "AGENTE", text: "resposta do agente", createdAt: new Date("2026-12-20T10:00:01Z") } });
    await makeCase(p.id, "AMARELO", { summary: "Remédio acabando", reportedAt: new Date("2026-12-20T10:00:02Z") });
    await makeCase(p.id, "VERMELHO", { summary: "já resolvido", status: "RESOLVIDO", reportedAt: new Date("2026-12-19T10:00:00Z") });

    const res = await wallet(p.id);
    expect(res.status).toBe(200);
    expect(res.body.profile).toMatchObject({ name: "Dona Lúcia", bond: "Mãe", neighborhood: "Rio do Ouro" });
    expect(res.body.conditions.map((i: { label: string }) => i.label)).toEqual(["pressão alta"]);
    expect(res.body.medications[0]).toMatchObject({ label: "Losartana" });
    expect(res.body.activeAlerts).toHaveLength(1);
    expect(res.body.activeAlerts[0]).toMatchObject({ priority: "AMARELO", summary: "Remédio acabando" });

    const kinds = res.body.timeline.map((t: { kind: string }) => t.kind);
    expect(kinds).toEqual(["ALERTA", "CONVERSA", "ALERTA"]); // mais recente primeiro, sem as falas do agente
  });

  it("perfil sem histórico devolve listas vazias", async () => {
    const p = await makeProfile();
    const res = await wallet(p.id);
    expect(res.body).toMatchObject({ conditions: [], medications: [], activeAlerts: [], timeline: [] });
  });

  it("perfil inexistente: 404", async () => {
    expect((await wallet("nao-existe")).status).toBe(404);
  });

  it("não mistura dados de outro perfil", async () => {
    const a = await makeProfile({ name: "A" });
    const b = await makeProfile({ name: "B" });
    await prisma.healthRecordItem.create({ data: { profileId: a.id, kind: "CONDICAO_SINTOMA", label: "só da A" } });
    expect((await wallet(b.id)).body.conditions).toEqual([]);
  });
});
