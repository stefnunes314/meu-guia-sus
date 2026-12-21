import { normalize } from "./normalize.js";
import { priorityRank, type Priority } from "./types.js";

export type RedCategory = "CLINICO" | "SAUDE_MENTAL";

export interface Classification {
  priority: Priority;
  /** Rótulos dos padrões que dispararam (para auditoria e testes). Sem texto do usuário. */
  reasons: string[];
  /** Presente quando o nível é VERMELHO. */
  redCategory?: RedCategory;
}

interface Rule {
  label: string;
  re: RegExp;
  /** Se true, ignora a ocorrência quando vier negada ("sem dor no peito"). */
  negatable?: boolean;
  category?: RedCategory;
}

const RED_RULES: Rule[] = [
  { label: "dor_no_peito", re: /\b(dor|dores|aperto|pressao|queimacao) (forte |intensa )?(no|do|de|em) (o )?peito\b/, negatable: true },
  { label: "dor_toracica", re: /\bdor toracica\b/, negatable: true },
  { label: "falta_de_ar", re: /\bfalta de ar\b/, negatable: true },
  { label: "sem_ar", re: /\b(estou|esta|ficou|ficando|to|tou) sem ar\b/ },
  { label: "nao_consegue_respirar", re: /\b(nao|n) (consigo|consegue|conseguindo) respirar\b/ },
  { label: "dificuldade_respirar", re: /\bdificuldade (pra|para|de|em) respirar\b/, negatable: true },
  { label: "desmaio", re: /\b(desmai(o|ou|ei|ando|ar)|desmaiad[oa])\b/, negatable: true },
  { label: "perda_consciencia", re: /\b(perdeu|perdi|perdendo) (a |os )?(consciencia|sentidos)\b|\binconsciente\b|\bnao responde\b/, negatable: true },
  { label: "fala_alterada", re: /\b(perdeu|perdi) a fala\b|\bfala (enrolada|arrastada|embolada)\b|\bnao (consegue|consigo) falar\b/ },
  { label: "boca_ou_rosto_torto", re: /\b(boca|rosto|cara) torta?\b/ },
  { label: "perda_de_forca", re: /\bperda de forca\b|\b(perdeu|perdi) a forca\b|\bfraqueza (de|em|no|na) (um|o) lado\b|\bparalisia\b|\bnao (mexe|mexo|consegue mexer|consigo mexer) (o |a |um |uma )?(braco|perna|lado)\b/, negatable: true },
  { label: "formigamento_um_lado", re: /\bformigamento (de|em|no|na) (um|o) lado\b/ },
  { label: "perda_visao_subita", re: /\b(perdeu|perdi) a visao\b|\bvisao (escura|turva) de repente\b/ },
  { label: "sangramento_grave", re: /\bsangramento (grave|intenso|forte|muito forte|que nao para)\b|\bmuito sangue\b|\bsangrando (muito|bastante|sem parar)\b/, negatable: true },
  { label: "vomito_com_sangue", re: /\bvomit(ando|ou|ei|o) (com )?sangue\b/, negatable: true },
  { label: "convulsao", re: /\bconvuls(ao|oes|ionando|iono|ionou)\b|\bcrise convulsiva\b/, negatable: true },
  { label: "crise_grave", re: /\bcrise (muito )?(grave|forte|intensa)\b/, negatable: true },
  { label: "engasgo", re: /\bengasgad[oa]\b|\bengasgou\b/, negatable: true },
  { label: "risco_vida", re: /\b(acho que )?vou morrer\b/ },
  { label: "suicidio", re: /\b(quero|vou|penso em|pensando em) (me matar|tirar (a )?minha vida|acabar com (a )?minha vida)\b|\bsuicidio\b/, category: "SAUDE_MENTAL" },
];

const YELLOW_RULES: Rule[] = [
  { label: "acabou_remedio", re: /\b(acabou|acabaram|terminou|faltou) (o |a |os |as |meu |minha |meus |minhas )?(remedio|remedios|medicamento|medicamentos|insulina|comprimido|comprimidos|medicacao)\b/ },
  { label: "sem_remedio", re: /\b(estou|esta|ficou|ficando|to|tou|ficamos|estamos) sem (o |a |os |as )?(remedio|remedios|medicamento|medicamentos|insulina|receita|medicacao)\b/ },
  { label: "falta_remedio", re: /\bfalta (de )?(remedio|remedios|medicamento|medicamentos|insulina|medicacao)\b/ },
  { label: "receita_vencida", re: /\breceita (vencida|venceu|vencendo|acabou)\b/ },
  { label: "parou_medicacao", re: /\b(parei|parou|paramos) de tomar\b|\bnao (consegui|consegue|conseguimos) tomar\b/ },
  { label: "piora", re: /\b(piorou|piorei|piorando|piora|agravou|agravando)\b|\bnao (melhorou|melhora|passou|passa)\b/, negatable: true },
  { label: "febre_persistente", re: /\bfebre (alta|ha \d+ dias?|ha dias|que nao passa)\b/ },
  { label: "dor_forte", re: /\bdor (muito )?forte\b|\bdor ha \d+ dias?\b/ },
];

// Negação curta imediatamente antes do termo: "sem", "nao tenho/sinto/estou com...", "nunca tive".
const NEGATION_BEFORE =
  /(?:^|\s)(?:sem(?: nenhuma?)?|nem|nunca (?:tive|senti|teve|sentiu)|nao (?:tenho|tem|sinto|sente|tive|teve|senti|sentiu|estou com|esta com|estava com|apresenta|apresentou))\s$/;

function matches(text: string, rules: Rule[]): Rule[] {
  const hit: Rule[] = [];
  for (const rule of rules) {
    const re = new RegExp(rule.re.source, "g");
    for (const m of text.matchAll(re)) {
      const before = text.slice(0, m.index ?? 0);
      const negated = rule.negatable && NEGATION_BEFORE.test(before.trimEnd() + " ");
      if (!negated) {
        hit.push(rule);
        break;
      }
    }
  }
  return hit;
}

/** Classificação por regras. Na dúvida, prefere o nível mais alto. */
export function classifyByRules(rawText: string): Classification {
  const text = normalize(rawText);

  const red = matches(text, RED_RULES);
  if (red.length > 0) {
    const mental = red.some((r) => r.category === "SAUDE_MENTAL");
    return {
      priority: "VERMELHO",
      reasons: red.map((r) => r.label),
      redCategory: mental ? "SAUDE_MENTAL" : "CLINICO",
    };
  }

  const yellow = matches(text, YELLOW_RULES);
  if (yellow.length > 0) {
    return { priority: "AMARELO", reasons: yellow.map((r) => r.label) };
  }

  return { priority: "VERDE", reasons: [] };
}

/** Combina regras e modelo. O nível mais alto vence: o modelo nunca rebaixa um VERMELHO por regra. */
export function combinePriority(rules: Priority, model: Priority | null | undefined): Priority {
  if (!model) return rules;
  return priorityRank[rules] <= priorityRank[model] ? rules : model;
}
