import { describe, expect, it } from "vitest";
import { inferNeed, resolveNeed } from "../../src/domain/serviceNeed.js";

describe("inferNeed", () => {
  it.each([
    ["onde posso renovar minha receita?", "UBS"],
    ["preciso renovar a receita da minha mãe", "UBS"],
    ["onde tomo vacina?", "UBS"],
    ["quero marcar uma consulta", "UBS"],
    ["onde fica a UBS mais perto?", "UBS"],
    ["onde posso ir para fazer um exame?", "UBS"],
    ["onde tem posto de saúde?", "UBS"],
    ["onde posso pegar o remédio de pressão?", "VACINAS_REMEDIOS"],
    ["tem farmácia do SUS perto?", "VACINAS_REMEDIOS"],
    ["estou com muita ansiedade", "CAPS"],
    ["onde tem CAPS?", "CAPS"],
    ["onde fica a UPA?", "UPA"],
    ["preciso de um pronto-socorro", "UPA"],
  ] as const)("%s -> %s", (text, need) => {
    expect(inferNeed("VERDE", text)).toBe(need);
  });

  it("urgência sempre aponta para UPA, mesmo que o texto fale de outra coisa", () => {
    expect(inferNeed("VERMELHO", "minha mãe desmaiou depois de pegar o remédio")).toBe("UPA");
  });

  it("amarelo sem pedido explícito de lugar cai na UBS", () => {
    expect(inferNeed("AMARELO", "minha mãe piorou")).toBe("UBS");
  });

  it.each(["bom dia", "obrigada", "tudo bem?", ""])("conversa sem pedido de lugar não indica unidade: %j", (text) => {
    expect(inferNeed("VERDE", text)).toBeNull();
  });
});

describe("resolveNeed", () => {
  it("o texto manda; a sugestão do modelo só vale quando o texto não indicou nada", () => {
    expect(resolveNeed("VERDE", "onde tomo vacina?", "CAPS")).toBe("UBS");
    expect(resolveNeed("VERDE", "me ajuda com isso", "CAPS")).toBe("CAPS");
    expect(resolveNeed("VERDE", "me ajuda com isso", "SAMU")).toBe("UPA");
    expect(resolveNeed("VERDE", "me ajuda com isso", "FARMACIA")).toBe("VACINAS_REMEDIOS");
  });
  it("sem texto útil e sem sugestão: nada", () => {
    expect(resolveNeed("VERDE", "oi", "NENHUM")).toBeNull();
    expect(resolveNeed("VERDE", "oi", undefined)).toBeNull();
  });
});
