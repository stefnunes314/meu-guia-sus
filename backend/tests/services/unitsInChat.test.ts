import { beforeEach, describe, expect, it } from "vitest";
import { fakeModel, makeFacility, makeProfile, modelOutput, prisma, resetDb, uid } from "../helpers.js";
import { handleMessage } from "../../src/services/messageService.js";
import type { Geocoder } from "../../src/services/geocoder.js";

beforeEach(resetDb);

const send = (model: ReturnType<typeof fakeModel>["model"], profileId: string, text: string) =>
  handleMessage({ prisma, model }, { profileId, clientMessageId: uid(), text });

/** Região de Rio do Ouro: a UBS fica no bairro; a UPA e o CAPS, mais longe. */
async function seedRegion() {
  await makeFacility({ name: "Polo Sanitario Rio do Ouro", type: "UBS", neighborhood: "Rio do Ouro", lat: -22.888806, lng: -42.988861 });
  await makeFacility({ name: "USF Hiparco Ferreira", type: "UBS", neighborhood: "Engenho do Rocado", lat: -22.8955, lng: -42.9885 });
  await makeFacility({ name: "UPA 24h Sao Goncalo I", type: "UPA", neighborhood: "Colubande", lat: -22.8355, lng: -43.0058 });
  await makeFacility({ name: "CAPS Infantojuvenil", type: "CAPS", neighborhood: "Ze Garoto", lat: -22.8235, lng: -43.0405 });
}

describe("o agente indica unidades reais e não manda a pessoa para fora do site", () => {
  it("renovar receita: a resposta do modelo manda ao Google Maps e ao Conecte SUS, mas o usuário recebe a UBS real", async () => {
    await seedRegion();
    const p = await makeProfile();
    const { model } = fakeModel(
      modelOutput({ reply: "Para encontrar a UBS mais próxima, acesse o site do Conecte SUS ou procure no Google Maps por Unidade Básica de Saúde." }),
    );
    const { messages } = await send(model, p.id, "onde posso renovar minha receita?");
    const reply = messages[1];

    expect(reply.text).not.toMatch(/google|maps|conecte|site do/i);
    expect(reply.text).toContain("Polo Sanitario Rio do Ouro");
    expect(reply.text).toContain("Onde Ir & SUS");
    expect(reply.serviceType).toBe("UBS");
  });

  it("o modelo recebe só as unidades certas para o pedido, da mais perto para a mais longe", async () => {
    await seedRegion();
    const p = await makeProfile();
    const { model, calls } = fakeModel(modelOutput());
    await send(model, p.id, "onde tomo vacina?");
    const names = calls[0].nearby!.map((u) => u.name);
    expect(names).toEqual(["Polo Sanitario Rio do Ouro", "USF Hiparco Ferreira"]); // só UBS, sem a UPA nem o CAPS
    expect(calls[0].nearby![0].distanceKm).toBeLessThan(calls[0].nearby![1].distanceKm);
  });

  it("urgência: sempre acrescenta a UPA mais próxima (dado real) ao aviso do SAMU 192", async () => {
    await seedRegion();
    const p = await makeProfile();
    const { model } = fakeModel(modelOutput({ priority: "VERDE", reply: "Sinto muito." }));
    const { messages } = await send(model, p.id, "estou com dor no peito e falta de ar");
    expect(messages[1].text).toContain("192");
    expect(messages[1].text).toContain("UPA 24h Sao Goncalo I");
    expect(messages[1].serviceType).toBe("UPA");
  });

  it("urgência com a IA fora do ar também indica a UPA", async () => {
    await seedRegion();
    const p = await makeProfile();
    const { model } = fakeModel(new Error("sem rede"));
    const { messages } = await send(model, p.id, "ela desmaiou");
    expect(messages[1].text).toContain("192");
    expect(messages[1].text).toContain("UPA 24h Sao Goncalo I");
  });

  it("amarelo com a IA fora do ar indica a UBS mais próxima", async () => {
    await seedRegion();
    const p = await makeProfile();
    const { model } = fakeModel(new Error("503"));
    const { messages } = await send(model, p.id, "acabou o remédio de pressão");
    expect(messages[1].text).toContain("Polo Sanitario Rio do Ouro");
  });

  it("se o modelo já citou a unidade, ela não é repetida", async () => {
    await seedRegion();
    const p = await makeProfile();
    const { model } = fakeModel(modelOutput({ reply: "Vá ao Polo Sanitario Rio do Ouro, que fica no seu bairro." }));
    const { messages } = await send(model, p.id, "onde tem UBS?");
    expect(messages[1].text.match(/Polo Sanitario Rio do Ouro/g)).toHaveLength(1);
    expect(messages[1].text).toContain("Onde Ir & SUS");
    // e o aviso do mapa não vem duplicado quando a própria resposta já o menciona
  });

  it("não repete a indicação do mapa se o modelo já a fez", async () => {
    await seedRegion();
    const p = await makeProfile();
    const { model } = fakeModel(modelOutput({ reply: 'Vá ao Polo Sanitario Rio do Ouro. Mais opções na aba "Onde Ir & SUS" do site.' }));
    const { messages } = await send(model, p.id, "onde tem UBS?");
    expect(messages[1].text.match(/Onde Ir/g)).toHaveLength(1);
  });

  it("IA fora do ar mas com unidade para indicar: responde só com ela, sem mensagem de erro", async () => {
    await seedRegion();
    const p = await makeProfile();
    const { model } = fakeModel(new Error("timeout"));
    const { messages } = await send(model, p.id, "onde tomo vacina?");
    expect(messages[1].text).not.toMatch(/dificuldade/i);
    expect(messages[1].text).toContain("Polo Sanitario Rio do Ouro");
    expect(messages[1].serviceType).toBe("UBS");
  });

  it("sem nenhuma unidade cadastrada: manda para a aba do site, sem inventar e sem quebrar", async () => {
    const p = await makeProfile();
    const { model, calls } = fakeModel(modelOutput({ reply: "Posso ajudar com isso." }));
    const { messages } = await send(model, p.id, "onde tem UBS perto?");
    expect(calls[0].nearby).toEqual([]);
    expect(messages[1].text).toContain('aba "Onde Ir & SUS"');
    expect(messages[1].text).not.toMatch(/UBS mais próxima:/);
  });

  it("usa o bairro do perfil: quem mora perto da UPA recebe a UPA como a mais próxima", async () => {
    await seedRegion();
    const p = await makeProfile({ neighborhood: "Colubande" });
    const { model } = fakeModel(modelOutput({ priority: "VERMELHO" }));
    const { messages } = await send(model, p.id, "ele está sem ar");
    expect(messages[1].text).toMatch(/UPA 24h Sao Goncalo I.*no seu bairro/s);
  });

  it("conversa sem pedido de lugar não recebe unidade nem botão", async () => {
    await seedRegion();
    const p = await makeProfile();
    const { model, calls } = fakeModel(modelOutput({ reply: "Bom dia! Como posso ajudar?" }));
    const { messages } = await send(model, p.id, "bom dia");
    expect(calls[0].nearby).toBeUndefined();
    expect(messages[1].text).toBe("Bom dia! Como posso ajudar?");
    expect(messages[1].serviceType).toBeNull();
  });

  it("sem pedido claro no texto, usa o tipo que o modelo sugeriu", async () => {
    await seedRegion();
    const p = await makeProfile();
    const { model } = fakeModel(modelOutput({ suggestedServiceType: "CAPS", reply: "Entendo como você se sente." }));
    const { messages } = await send(model, p.id, "estou me sentindo muito mal ultimamente");
    expect(messages[1].serviceType).toBe("CAPS");
    expect(messages[1].text).toContain("CAPS Infantojuvenil");
  });

  it("o tipo indicado fica gravado na mensagem e volta ao ler a conversa", async () => {
    await seedRegion();
    const p = await makeProfile();
    const { model } = fakeModel(modelOutput());
    await send(model, p.id, "onde tomo vacina?");
    const saved = await prisma.message.findFirstOrThrow({ where: { profileId: p.id, author: "AGENTE", serviceType: { not: null } } });
    expect(saved.serviceType).toBe("UBS");
  });
});
describe("o agente usa o CEP do perfil", () => {
  const at = (lat: number, lng: number): Geocoder => ({ locateCep: async () => ({ lat, lng, neighborhood: null }) });
  it("perfil de outra cidade recebe a unidade perto do CEP dele, não a de Rio do Ouro", async () => {
    await seedRegion();
    await makeFacility({ name: "UPA Itaipuacu", type: "UPA", neighborhood: "Itaipuacu", city: "Maricá", ibgeCode: "330270", lat: -22.9668, lng: -42.9137 });
    const p = await makeProfile({ neighborhood: "Jardim Atlântico", cep: "24933-080" });
    const { model, calls } = fakeModel(modelOutput({ priority: "VERDE", reply: "Procure ajuda agora." }));
    const { messages } = await handleMessage({ prisma, model, geocoder: at(-22.9694, -42.9118) }, { profileId: p.id, clientMessageId: uid(), text: "estou com dor no peito" });
    expect(calls[0].nearby?.[0].name).toBe("UPA Itaipuacu");
    expect(messages[1].text).toContain("UPA ou hospital mais próximo: UPA Itaipuacu");
  });
  it("CEP que não se localiza cai no bairro do perfil", async () => {
    await seedRegion();
    const p = await makeProfile({ neighborhood: "Rio do Ouro", cep: "24753-000" });
    const { model, calls } = fakeModel(modelOutput());
    await handleMessage({ prisma, model, geocoder: { locateCep: async () => null } }, { profileId: p.id, clientMessageId: uid(), text: "onde tem UBS perto?" });
    expect(calls[0].nearby?.[0].name).toBe("Polo Sanitario Rio do Ouro");
  });
  it("se o modelo já citou uma das unidades reais, a indicação não se repete", async () => {
    await seedRegion();
    const p = await makeProfile();
    const { model } = fakeModel(modelOutput({ reply: "Vá à USF Hiparco Ferreira, que fica perto." }));
    const { messages } = await send(model, p.id, "onde tem UBS perto?");
    expect(messages[1].text).not.toContain("UBS mais próxima:");
  });
});
