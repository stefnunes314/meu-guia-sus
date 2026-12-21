import { describe, expect, it } from "vitest";
import { applySafety, findViolations } from "../../src/domain/safetyFilter.js";
import { NO_EXTERNAL_REPLY, RED_BLOCK } from "../../src/domain/messages.js";
import { describeNearest, withNearest, type NearbyUnit } from "../../src/domain/locator.js";

describe("o agente não manda a pessoa para fora do site", () => {
  it.each([
    "Procure no Google Maps por Unidade Básica de Saúde perto de você.",
    "Acesse o site do Conecte SUS para encontrar a unidade.",
    "Veja em https://conectesus.saude.gov.br/unidades",
    "Entre em www.saude.gov.br e procure sua cidade.",
    "Baixe o aplicativo Meu SUS Digital.",
    "Pesquise na internet a UBS mais próxima.",
    "Mande uma mensagem pelo WhatsApp da prefeitura.",
    "Ligue para o Disque Saúde 136.",
  ])("bloqueia: %s", (t) => {
    expect(findViolations(t, "VERDE")).toContain("REDIRECIONA_FORA");
  });

  it.each([
    'Use a aba "Onde Ir & SUS" aqui no site para ver as unidades.',
    "A USF Hiparco Ferreira fica a 0,8 km. Veja outras opções na aba Onde Ir & SUS aqui no site.",
    "Em caso de urgência, ligue para o SAMU no 192.",
    "Você também pode ligar para o CVV no 188.",
    "Pergunte na recepção da sua unidade de saúde.",
  ])("permite: %s", (t) => {
    expect(findViolations(t, "AMARELO")).toEqual([]);
  });

  it("troca a resposta por uma que guia pelo nosso site", () => {
    const r = applySafety("Procure no Google Maps por UBS perto de você.", "VERDE");
    expect(r.replaced).toBe(true);
    expect(r.text).toBe(NO_EXTERNAL_REPLY);
    expect(r.text).toContain("Onde Ir & SUS");
    expect(r.text).not.toMatch(/google|maps/i);
  });

  it("se também houver prescrição, vale a resposta segura mais restritiva", () => {
    const r = applySafety("Tome 2 comprimidos de dipirona e veja no Google.", "VERDE");
    expect(r.replaced).toBe(true);
    expect(r.text).not.toBe(NO_EXTERNAL_REPLY);
  });

  it("em urgência o link externo some junto com o resto: fica só o bloco fixo", () => {
    expect(applySafety("Veja o mapa no Google Maps.", "VERMELHO").text).toBe(RED_BLOCK);
  });
});

const unit = (o: Partial<NearbyUnit> = {}): NearbyUnit => ({
  name: "Polo Sanitario Rio do Ouro",
  type: "UBS",
  address: "Avenida Eugenio Borges, S/N",
  neighborhood: "Rio do Ouro",
  distanceKm: 0.6,
  ...o,
});

describe("describeNearest / withNearest", () => {
  it("cita nome, endereço e distância e manda para a aba do site", () => {
    const t = describeNearest([unit()], "UBS");
    expect(t).toContain("UBS mais próxima: Polo Sanitario Rio do Ouro");
    expect(t).toContain("Avenida Eugenio Borges, S/N, Rio do Ouro");
    expect(t).toContain("a cerca de 0,6 km");
    expect(t).toContain('aba "Onde Ir & SUS"');
  });

  it("muito perto vira 'no seu bairro'; UPA usa o rótulo certo", () => {
    expect(describeNearest([unit({ distanceKm: 0.1 })], "UBS")).toContain("no seu bairro");
    expect(describeNearest([unit({ type: "UPA", name: "UPA 24h" })], "UPA")).toContain("UPA ou hospital mais próximo: UPA 24h");
  });

  it("sem unidades, manda para a aba do site em vez de inventar", () => {
    const t = describeNearest([], "UBS");
    expect(t).toContain('aba "Onde Ir & SUS"');
    expect(t).not.toMatch(/UBS mais próxima:/);
  });

  it("não repete a unidade se a resposta já a citou; sem necessidade, não mexe na resposta", () => {
    const reply = "Vá ao Polo Sanitário Rio do Ouro, que fica perto.";
    const out = withNearest(reply, [unit({ name: "Polo Sanitario Rio do Ouro" })], "UBS");
    expect(out.match(/Polo Sanit/gi)).toHaveLength(1);
    expect(out).toContain("Onde Ir & SUS");
    expect(withNearest("Bom dia!", [unit()], null)).toBe("Bom dia!");
  });
});
