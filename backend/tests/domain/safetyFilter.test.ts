import { describe, it, expect } from "vitest";
import { applySafety, findViolations } from "../../src/domain/safetyFilter.js";
import { RED_BLOCK, RED_BLOCK_MENTAL, SAFE_REPLY } from "../../src/domain/messages.js";

describe("diagnóstico", () => {
  it.each([
    "Você tem diabetes, procure a unidade.",
    "Sua mãe está com pneumonia.",
    "Isso é um infarto.",
    "Provavelmente é ansiedade.",
    "O diagnóstico é gastrite.",
  ])("bloqueia: %s", (t) => {
    expect(findViolations(t, "VERDE")).toContain("DIAGNOSTICO");
  });

  it("aceita orientação sem diagnóstico", () => {
    expect(findViolations("Esses sinais merecem avaliação. Procure a UBS mais próxima.", "AMARELO")).toEqual([]);
  });
});

describe("prescrição e dose", () => {
  it.each([
    "Tome dois comprimidos de dipirona.",
    "Aumente a dose da losartana.",
    "Pode parar de tomar o remédio.",
    "Use 500 mg de paracetamol.",
    "Suspenda o medicamento por uns dias.",
  ])("bloqueia: %s", (t) => {
    expect(findViolations(t, "AMARELO").length).toBeGreaterThan(0);
  });

  it.each([
    "Não aumente a dose por conta própria. Converse com o farmacêutico.",
    "Nunca suspenda o medicamento sem falar com a equipe de saúde.",
    "Tome água e procure a UBS.",
    "Leve a receita original à unidade de saúde.",
  ])("permite orientação segura: %s", (t) => {
    expect(findViolations(t, "AMARELO")).toEqual([]);
  });
});

describe("applySafety", () => {
  it("troca resposta com violação por resposta segura (não vermelho)", () => {
    const r = applySafety("Você tem diabetes. Tome metformina.", "AMARELO");
    expect(r.text).toBe(SAFE_REPLY);
    expect(r.replaced).toBe(true);
  });

  it("mantém resposta limpa", () => {
    const r = applySafety("Vou te ajudar a achar a UBS. Posso anotar isso na sua carteira?", "VERDE");
    expect(r.replaced).toBe(false);
  });

  it("vermelho sempre inicia com UPA/SAMU 192", () => {
    const r = applySafety("Sinto muito que esteja passando por isso.", "VERMELHO");
    expect(r.text.startsWith(RED_BLOCK)).toBe(true);
    expect(r.text).toContain("192");
  });

  it("vermelho descarta resposta do modelo com espera ou cuidado caseiro", () => {
    const r = applySafety("Descanse e tome um chá, aguarde melhorar.", "VERMELHO");
    expect(r.text).toBe(RED_BLOCK);
    expect(r.violations).toContain("CUIDADO_CASEIRO_EM_URGENCIA");
  });

  it("vermelho com resposta vazia ainda devolve o bloco", () => {
    expect(applySafety("", "VERMELHO").text).toBe(RED_BLOCK);
  });

  it("saúde mental inclui CVV 188 e SAMU 192", () => {
    const r = applySafety("Estou aqui com você.", "VERMELHO", "SAUDE_MENTAL");
    expect(r.text).toContain(RED_BLOCK_MENTAL);
    expect(r.text).toContain("188");
    expect(r.text).toContain("192");
  });
});
