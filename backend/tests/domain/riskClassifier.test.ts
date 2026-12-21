import { describe, it, expect } from "vitest";
import { classifyByRules, combinePriority } from "../../src/domain/riskClassifier.js";

const red = [
  "estou com dor no peito e falta de ar",
  "minha mãe está com uma dor forte no peito",
  "Sinto aperto no peito",
  "ele desmaiou agora",
  "meu pai desmaiou na cozinha!!",
  "não consigo respirar direito",
  "n consigo respirar",
  "estou sem ar",
  "ela está com a fala enrolada e a boca torta",
  "perdeu a força do lado esquerdo",
  "meu avô perdeu a fala de repente",
  "está sangrando muito e não para",
  "sangramento intenso depois do parto",
  "vomitando sangue",
  "teve uma convulsão",
  "minha filha engasgou",
  "quero me matar",
  "não passa a dor no peito", // "não" antes de "passa" não é negação da dor
  "DOR NO PEITO",
  "Estou com dor no peito há duas horas, tomei remédio e não melhorou",
];

const yellow = [
  "acabou o remédio de pressão da minha mãe",
  "estou sem insulina",
  "a receita venceu",
  "minha mãe está sem remédio há 3 dias",
  "parei de tomar o remédio",
  "depois da consulta eu piorei",
  "não melhorou depois do tratamento",
  "febre alta desde ontem",
  "falta remédio no posto",
  "dor forte na perna",
];

const green = [
  "onde tem UBS perto de mim?",
  "como faço para vacinar meu filho",
  "quais são os direitos no SUS",
  "tudo bem, estou seguindo o tratamento direitinho",
  "bom dia",
  "",
];

const negated = [
  "não tenho dor no peito",
  "sem dor no peito, só cansaço",
  "ele não sentiu falta de ar",
  "nunca tive desmaio",
  "não estou com falta de ar",
];

describe("classifyByRules", () => {
  it.each(red)("VERMELHO: %s", (t) => {
    expect(classifyByRules(t).priority).toBe("VERMELHO");
  });
  it.each(yellow)("AMARELO: %s", (t) => {
    expect(classifyByRules(t).priority).toBe("AMARELO");
  });
  it.each(green)("VERDE: %j", (t) => {
    expect(classifyByRules(t).priority).toBe("VERDE");
  });
  it.each(negated)("negação não dispara vermelho: %s", (t) => {
    expect(classifyByRules(t).priority).not.toBe("VERMELHO");
  });

  it("vermelho vence amarelo na mesma frase", () => {
    expect(classifyByRules("acabou o remédio e agora estou com dor no peito").priority).toBe("VERMELHO");
  });

  it("marca categoria de saúde mental", () => {
    expect(classifyByRules("quero me matar").redCategory).toBe("SAUDE_MENTAL");
    expect(classifyByRules("falta de ar").redCategory).toBe("CLINICO");
  });

  it("não devolve o texto do usuário nos motivos", () => {
    const r = classifyByRules("meu nome é Maria e estou com dor no peito");
    expect(r.reasons.join(" ")).not.toContain("Maria");
  });
});

describe("combinePriority", () => {
  it("regra vermelha não é rebaixada pelo modelo", () => {
    expect(combinePriority("VERMELHO", "VERDE")).toBe("VERMELHO");
  });
  it("modelo pode elevar o nível", () => {
    expect(combinePriority("VERDE", "AMARELO")).toBe("AMARELO");
    expect(combinePriority("AMARELO", "VERMELHO")).toBe("VERMELHO");
  });
  it("sem modelo, vale a regra", () => {
    expect(combinePriority("AMARELO", null)).toBe("AMARELO");
    expect(combinePriority("VERDE", undefined)).toBe("VERDE");
  });
});
