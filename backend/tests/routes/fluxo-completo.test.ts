import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { fakeModel, makeTestApp, modelOutput, resetDb, uid } from "../helpers.js";
beforeEach(resetDb);
/** Critério de aceite R11: cidadão escreve → agente orienta → Carteira Viva atualiza com o alerta. */
describe("fluxo ponta a ponta", () => {
  it("urgência: do cadastro do perfil até o alerta na Carteira Viva", async () => {
    const { model } = fakeModel(modelOutput({ priority: "VERDE", symptoms: ["dor no peito"], reply: "Sinto muito." }));
    const { app } = makeTestApp({ model });
    const cidadao = request.agent(app); // o mesmo navegador: guarda os cookies
    // 0) a pessoa cria o próprio perfil e entra com o Google
    const created = await cidadao.post("/api/profiles").send({ name: "Dona Lúcia", relation: "TITULAR", ageGroup: "Idoso (60 ou mais)", neighborhood: "Rio do Ouro", cep: "24753-000" });
    const profileId: string = created.body.profile.id;
    await cidadao.post("/api/auth/google").send({ credential: "valid-ana" });
    // 1) cidadão relata; a regra vence o modelo e a resposta manda ao 192
    const sent = await cidadao.post("/api/chat/messages").send({ profileId, clientMessageId: uid(), text: "estou com dor no peito e falta de ar" });
    expect(sent.body.messages[1]).toMatchObject({ author: "AGENTE", priority: "VERMELHO" });
    expect(sent.body.messages[1].text).toContain("192");
    // 2) carteira atualizada com a condição e o alerta
    const wallet = await cidadao.get(`/api/wallet/${profileId}`);
    expect(wallet.body.conditions.map((c: { label: string }) => c.label)).toContain("dor no peito");
    expect(wallet.body.activeAlerts.map((a: { priority: string }) => a.priority)).toEqual(["VERMELHO"]);
  });
  it("dois visitantes não enxergam a conversa um do outro", async () => {
    const { model } = fakeModel(modelOutput());
    const { app } = makeTestApp({ model });
    const a = request.agent(app);
    const b = request.agent(app);
    const pa = (await a.post("/api/profiles").send({ name: "A", relation: "TITULAR", ageGroup: "Adulto (18 a 59)", neighborhood: "Rio do Ouro", cep: "24753-000" })).body.profile.id;
    const pb = (await b.post("/api/profiles").send({ name: "B", relation: "TITULAR", ageGroup: "Adulto (18 a 59)", neighborhood: "Colubandê", cep: "24744-000" })).body.profile.id;
    await a.post("/api/chat/messages").send({ profileId: pa, clientMessageId: uid(), text: "ela desmaiou" });
    await b.post("/api/chat/messages").send({ profileId: pb, clientMessageId: uid(), text: "acabou o remédio" });
    expect((await b.get("/api/chat/messages").query({ profileId: pa })).status).toBe(404);
    expect((await a.get("/api/chat/messages").query({ profileId: pb })).status).toBe(404);
  });
});
