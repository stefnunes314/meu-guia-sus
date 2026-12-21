import { beforeEach, describe, expect, it } from "vitest";
import { fakeModel, makeProfile, modelOutput, prisma, resetDb, uid } from "../helpers.js";
import { handleMessage } from "../../src/services/messageService.js";
import { FALLBACK_REPLY, SAFE_REPLY, YELLOW_FALLBACK } from "../../src/domain/messages.js";

beforeEach(resetDb);

const send = (model: ReturnType<typeof fakeModel>["model"], profileId: string, text: string) =>
  handleMessage({ prisma, model }, { profileId, clientMessageId: uid(), text });

describe("urgência (VERMELHO)", () => {
  it("regra vence o modelo: relato grave vira VERMELHO mesmo se o modelo disser VERDE", async () => {
    const p = await makeProfile();
    const { model } = fakeModel(modelOutput({ priority: "VERDE", reply: "Posso ajudar com isso." }));
    const { messages } = await send(model, p.id, "estou com dor no peito e falta de ar");

    const [citizen, agent] = messages;
    expect(citizen.priority).toBe("VERMELHO");
    expect(agent.priority).toBe("VERMELHO");
    expect(agent.text).toContain("192");
    expect(agent.text).toMatch(/UPA|pronto-socorro/);

    const cases = await prisma.case.findMany();
    expect(cases).toHaveLength(1);
    expect(cases[0]).toMatchObject({ priority: "VERMELHO", priorityRank: 0, status: "ABERTO", neighborhood: "Rio do Ouro" });
  });

  it("descarta resposta do modelo que manda esperar em casa", async () => {
    const p = await makeProfile();
    const { model } = fakeModel(modelOutput({ priority: "VERMELHO", reply: "Descanse e tome um chá, aguarde passar." }));
    const { messages } = await send(model, p.id, "meu pai desmaiou");
    expect(messages[1].text).toContain("192");
    expect(messages[1].text).not.toMatch(/chá|aguarde/i);
  });

  it("modelo pode elevar para VERMELHO mesmo sem palavra-chave", async () => {
    const p = await makeProfile();
    const { model } = fakeModel(modelOutput({ priority: "VERMELHO", summary: "Sinal grave descrito de forma indireta" }));
    const { messages } = await send(model, p.id, "ele está esquisito e não responde direito");
    expect(messages[1].priority).toBe("VERMELHO");
    expect((await prisma.case.findMany())[0].summary).toBe("Sinal grave descrito de forma indireta");
  });

  it("saúde mental inclui CVV 188", async () => {
    const p = await makeProfile();
    const { model } = fakeModel(modelOutput());
    const { messages } = await send(model, p.id, "quero me matar");
    expect(messages[1].text).toContain("188");
    expect(messages[1].text).toContain("192");
  });
});

describe("amarelo e verde", () => {
  it("falta de remédio vira AMARELO com caso aberto e itens na carteira", async () => {
    const p = await makeProfile();
    const { model } = fakeModel(modelOutput({
      priority: "AMARELO", summary: "Remédio de pressão acabou", symptoms: ["pressão alta"], medications: ["remédio de pressão"],
      reply: "Procure a UBS para renovar a receita.",
    }));
    const { messages } = await send(model, p.id, "acabou o remédio de pressão da minha mãe");
    expect(messages[1].priority).toBe("AMARELO");
    const c = await prisma.case.findMany();
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ priority: "AMARELO", priorityRank: 1, summary: "Remédio de pressão acabou" });

    const items = await prisma.healthRecordItem.findMany({ orderBy: { kind: "asc" } });
    expect(items.map((i) => [i.kind, i.label])).toEqual([
      ["CONDICAO_SINTOMA", "pressão alta"],
      ["MEDICAMENTO_CUIDADO", "remédio de pressão"],
    ]);
  });

  it("não duplica caso aberto do mesmo perfil e nível", async () => {
    const p = await makeProfile();
    const { model } = fakeModel(modelOutput({ priority: "AMARELO", summary: "Falta de remédio" }));
    await send(model, p.id, "acabou o remédio");
    await send(model, p.id, "continua sem remédio, acabou o remédio");
    expect(await prisma.case.count()).toBe(1);
  });

  it("depois de resolvido, um novo relato abre outro caso", async () => {
    const p = await makeProfile();
    const { model } = fakeModel(modelOutput({ priority: "AMARELO" }));
    await send(model, p.id, "acabou o remédio");
    await prisma.case.updateMany({ data: { status: "RESOLVIDO" } });
    await send(model, p.id, "acabou o remédio de novo");
    expect(await prisma.case.count()).toBe(2);
  });

  it("dúvida geral é VERDE, não cria caso e mantém a resposta do modelo", async () => {
    const p = await makeProfile();
    const { model } = fakeModel(modelOutput({ reply: "A UBS do seu bairro vacina de segunda a sexta." }));
    const { messages } = await send(model, p.id, "onde tomo vacina?");
    expect(messages[1].priority).toBe("VERDE");
    // a resposta do modelo é mantida; a indicação da unidade vem depois, dos dados reais
    expect(messages[1].text.startsWith("A UBS do seu bairro vacina de segunda a sexta.")).toBe(true);
    expect(messages[1].text).toContain("Onde Ir & SUS");
    expect(await prisma.case.count()).toBe(0);
  });
});

describe("guardrails na resposta", () => {
  it("troca diagnóstico e prescrição do modelo pela resposta segura", async () => {
    const p = await makeProfile();
    const { model } = fakeModel(modelOutput({ reply: "Você tem diabetes. Tome 2 comprimidos de metformina." }));
    const { messages } = await send(model, p.id, "estou cansada e com sede");
    expect(messages[1].text).toBe(SAFE_REPLY);
  });
});

describe("falha do modelo", () => {
  it("VERDE: responde com a mensagem de fallback e não cria caso", async () => {
    const p = await makeProfile();
    const { model } = fakeModel(new Error("timeout"));
    const { messages } = await send(model, p.id, "bom dia");
    expect(messages[1].text).toBe(FALLBACK_REPLY);
    expect(await prisma.case.count()).toBe(0);
  });

  it("AMARELO: usa as regras e orienta a UBS", async () => {
    const p = await makeProfile();
    const { model } = fakeModel(new Error("503"));
    const { messages } = await send(model, p.id, "acabou o remédio");
    expect(messages[1].text.startsWith(YELLOW_FALLBACK)).toBe(true);
    expect(messages[1].text).toContain("Onde Ir & SUS");
    expect((await prisma.case.findMany())[0].priority).toBe("AMARELO");
  });

  it("VERMELHO: urgência continua funcionando sem modelo", async () => {
    const p = await makeProfile();
    const { model } = fakeModel(new Error("sem rede"));
    const { messages } = await send(model, p.id, "ela está com falta de ar");
    expect(messages[1].text).toContain("192");
    expect((await prisma.case.findMany())[0].priority).toBe("VERMELHO");
  });
});

describe("idempotência", () => {
  it("o mesmo clientMessageId não duplica mensagens, casos nem chamadas ao modelo", async () => {
    const p = await makeProfile();
    const { model, calls } = fakeModel(modelOutput({ priority: "AMARELO" }));
    const input = { profileId: p.id, clientMessageId: "cliente-abc-123", text: "acabou o remédio" };

    const first = await handleMessage({ prisma, model }, input);
    const again = await handleMessage({ prisma, model }, input);

    expect(again.messages.map((m) => m.id)).toEqual(first.messages.map((m) => m.id));
    expect(await prisma.message.count()).toBe(2);
    expect(await prisma.case.count()).toBe(1);
    expect(calls).toHaveLength(1);
  });

  it("clique duplo simultâneo gera uma única resposta", async () => {
    const p = await makeProfile();
    const { model, calls } = fakeModel(modelOutput());
    const input = { profileId: p.id, clientMessageId: "cliente-duplo-1", text: "onde tem UBS?" };

    await Promise.all([handleMessage({ prisma, model }, input), handleMessage({ prisma, model }, input)]);

    expect(calls).toHaveLength(1);
    expect(await prisma.message.count({ where: { author: "AGENTE" } })).toBe(1);
  });

  it("o mesmo clientMessageId em perfis diferentes não conflita", async () => {
    const a = await makeProfile();
    const b = await makeProfile({ name: "Outra pessoa" });
    const { model } = fakeModel(modelOutput());
    const id = "cliente-igual-1";
    await handleMessage({ prisma, model }, { profileId: a.id, clientMessageId: id, text: "oi" });
    await handleMessage({ prisma, model }, { profileId: b.id, clientMessageId: id, text: "oi" });
    expect(await prisma.message.count({ where: { author: "AGENTE" } })).toBe(2);
  });
});

describe("perfis e privacidade", () => {
  it("perfil inexistente devolve 404", async () => {
    const { model } = fakeModel(modelOutput());
    await expect(handleMessage({ prisma, model }, { profileId: "nao-existe", clientMessageId: uid(), text: "oi" })).rejects.toMatchObject({ status: 404 });
  });

  it("mensagem vazia sem mídia devolve 400", async () => {
    const p = await makeProfile();
    const { model } = fakeModel(modelOutput());
    await expect(send(model, p.id, "   ")).rejects.toMatchObject({ status: 400 });
  });

  it("não envia o nome do perfil ao modelo e inclui o histórico recente", async () => {
    const p = await makeProfile({ name: "Maria Aparecida Souza" });
    const { model, calls } = fakeModel(modelOutput());
    await send(model, p.id, "primeira pergunta");
    await send(model, p.id, "segunda pergunta");
    expect(JSON.stringify(calls)).not.toContain("Maria");
    expect(calls[1].history.some((h) => h.text === "primeira pergunta" && h.from === "cidadao")).toBe(true);
  });

  it("separa o histórico de cada perfil", async () => {
    const a = await makeProfile({ name: "A" });
    const b = await makeProfile({ name: "B" });
    const { model, calls } = fakeModel(modelOutput());
    await send(model, a.id, "segredo do perfil A");
    await send(model, b.id, "pergunta do B");
    expect(JSON.stringify(calls[1].history)).not.toContain("segredo");
  });
});
