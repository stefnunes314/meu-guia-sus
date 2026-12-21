import { normalize } from "./normalize.js";
import { NO_EXTERNAL_REPLY, RED_BLOCK, RED_BLOCK_MENTAL, SAFE_REPLY } from "./messages.js";
import type { Priority } from "./types.js";
import type { RedCategory } from "./riskClassifier.js";

export type Violation = "DIAGNOSTICO" | "PRESCRICAO" | "DOSE" | "CUIDADO_CASEIRO_EM_URGENCIA" | "REDIRECIONA_FORA";

const CONDITIONS =
  "diabetes|hipertensao|pressao alta|infarto|avc|derrame|ansiedade|depressao|infeccao|pneumonia|covid|dengue|gripe|asma|cancer|anemia|colesterol|arritmia|insuficiencia cardiaca|tuberculose|gastrite|enxaqueca";

const DIAGNOSIS_PATTERNS: RegExp[] = [
  new RegExp(
    `\\b(voce|ele|ela|sua mae|seu pai|seu filho|sua filha|seu marido|sua esposa)\\b.{0,20}\\b(tem|esta com|ta com|sofre de|esta tendo|desenvolveu|possui)\\b.{0,30}\\b(${CONDITIONS})\\b`,
  ),
  new RegExp(`\\b(isso|isto|esse quadro|seu quadro|o quadro)\\b.{0,15}\\b(e|parece|indica|sugere|significa)\\b.{0,20}\\b(${CONDITIONS})\\b`),
  new RegExp(`\\b(provavelmente|certamente|com certeza|deve ser|trata se de)\\b.{0,20}\\b(${CONDITIONS})\\b`),
  /\bo diagnostico (e|seria|de)\b/,
  /\bvoce foi diagnosticad[oa]\b/,
];

const MED_WORDS =
  "mg|ml|mcg|comprimido|comprimidos|gota|gotas|dose|doses|dosagem|remedio|remedios|medicamento|medicamentos|insulina|xarope|analgesico|antibiotico|anti inflamatorio|dipirona|paracetamol|ibuprofeno|losartana|metformina|captopril|enalapril|omeprazol|amoxicilina|aas|aspirina";

const PRESCRIPTION_PATTERNS: RegExp[] = [
  new RegExp(
    `\\b(tome|aumente|diminua|reduza|dobre|suspenda|interrompa|troque|substitua|inicie|comece a tomar|pare de tomar|pode parar de tomar|pode tomar|use|aplique)\\b.{0,40}\\b(${MED_WORDS})\\b`,
  ),
  /\b(aumentar|diminuir|reduzir|dobrar|suspender|interromper|trocar) (a |o |as |os )?(dose|doses|dosagem|medicacao|medicamento|remedio)\b/,
];

const DOSE_PATTERN = /\b\d+([.,]\d+)? ?(mg|ml|mcg|gotas?|comprimidos?)\b/;

/** "não aumente a dose" é uma orientação segura. Ignora a ocorrência se vier negada logo antes. */
const NEGATION_NEAR = /(?:^|\s)(?:nao|nunca|jamais|evite|sem orientacao de)\s(?:\w+\s){0,2}$/;

const HOME_CARE_PATTERNS: RegExp[] = [
  /\b(aguarde|espere|observe|descanse|repouse|relaxe|fique em casa|fique de repouso)\b/,
  /\b(cha|chas|agua com acucar|compressa|banho morno|dormir um pouco|esperar passar|ver se passa|se nao melhorar)\b/,
  /\bpode esperar\b|\bnao precisa de pressa\b|\bnao e nada grave\b|\bnada grave\b/,
];

/** Mandar a pessoa para fora do site: links, mapas, aplicativos e portais. O texto é normalizado (sem pontuação) antes. */
const EXTERNAL_PATTERNS: RegExp[] = [
  /\b(http|https|www)\b/,
  /\b(google|maps|waze|whatsapp|instagram|facebook|youtube)\b/,
  /\b(conecte sus|meu sus digital|gov br|saude gov|portal da saude)\b/,
  /\b(baixe|baixar|instale|instalar|acesse|acessar|entre no|visite) (o |a |no |na )?(aplicativo|app|site|portal|pagina)\b/,
  /\b(pesquise|pesquisar|procure|procurar|busque|buscar) (na internet|no google|online)\b/,
  /\bdisque saude\b|\b136\b/,
];

function hasUnnegated(text: string, patterns: RegExp[]): boolean {
  for (const p of patterns) {
    const re = new RegExp(p.source, "g");
    for (const m of text.matchAll(re)) {
      const before = text.slice(0, m.index ?? 0);
      if (!NEGATION_NEAR.test(before.trimEnd() + " ")) return true;
    }
  }
  return false;
}

export function findViolations(reply: string, priority: Priority): Violation[] {
  const text = normalize(reply);
  const out: Violation[] = [];
  if (hasUnnegated(text, DIAGNOSIS_PATTERNS)) out.push("DIAGNOSTICO");
  if (hasUnnegated(text, PRESCRIPTION_PATTERNS)) out.push("PRESCRICAO");
  if (DOSE_PATTERN.test(text)) out.push("DOSE");
  if (EXTERNAL_PATTERNS.some((p) => p.test(text))) out.push("REDIRECIONA_FORA");
  if (priority === "VERMELHO" && HOME_CARE_PATTERNS.some((p) => p.test(text))) {
    out.push("CUIDADO_CASEIRO_EM_URGENCIA");
  }
  return out;
}

export interface SafetyResult {
  text: string;
  violations: Violation[];
  replaced: boolean;
}

/**
 * Aplica os guardrails à resposta do modelo.
 * - VERMELHO: sempre começa com o bloco fixo UPA/SAMU 192. A resposta do modelo só segue se estiver limpa.
 * - Demais: se houver violação, troca por resposta segura.
 */
export function applySafety(reply: string, priority: Priority, redCategory: RedCategory = "CLINICO"): SafetyResult {
  const violations = findViolations(reply, priority);
  const clean = violations.length === 0 && reply.trim().length > 0;

  if (priority === "VERMELHO") {
    const block = redCategory === "SAUDE_MENTAL" ? RED_BLOCK_MENTAL : RED_BLOCK;
    return { text: clean ? `${block}\n\n${reply.trim()}` : block, violations, replaced: !clean };
  }

  if (!clean) {
    // Se o único problema foi mandar para fora do site, a resposta substituta já guia pelo nosso site.
    const onlyExternal = violations.length === 1 && violations[0] === "REDIRECIONA_FORA";
    return { text: onlyExternal ? NO_EXTERNAL_REPLY : SAFE_REPLY, violations, replaced: true };
  }
  return { text: reply.trim(), violations, replaced: false };
}
