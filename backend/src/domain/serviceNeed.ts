import { normalize } from "./normalize.js";
import type { Priority } from "./types.js";

/** Tipo de unidade que a pessoa precisa. Os mesmos valores do filtro da tela "Onde Ir & SUS". */
export type ServiceNeed = "UBS" | "UPA" | "CAPS" | "VACINAS_REMEDIOS";

const has = (t: string, re: RegExp) => re.test(t);

/**
 * Descobre, pelo texto da pessoa, qual serviço ela procura. Regras simples e previsíveis:
 * é daqui que sai a unidade real indicada na resposta, sem depender de o modelo lembrar.
 * Devolve null quando a mensagem não pede nenhum lugar (por exemplo, "bom dia").
 */
export function inferNeed(priority: Priority, rawText: string): ServiceNeed | null {
  if (priority === "VERMELHO") return "UPA";
  const t = normalize(rawText);

  if (has(t, /\b(caps|saude mental|depressao|depressivo|ansiedade|panico|dependencia quimica|alcool|drogas)\b/)) return "CAPS";
  if (has(t, /\b(upa|pronto socorro|pronto atendimento|emergencia|urgencia|hospital)\b/)) return "UPA";
  // Renovar receita, consulta e vacina acontecem na UBS.
  if (has(t, /\b(receita|renovar|renovacao|consulta|vacina|vacinas|vacinar|vacinacao|caderneta|exame|medico|enfermeiro|agendar|marcar)\b/)) return "UBS";
  // Retirar remédio: UBS com farmácia ou farmácia da rede.
  if (has(t, /\b(remedio|remedios|medicamento|medicamentos|insulina|farmacia|comprimido|comprimidos)\b/)) return "VACINAS_REMEDIOS";
  if (has(t, /\b(ubs|usf|posto de saude|unidade de saude|unidade basica|clinica da familia)\b/)) return "UBS";
  if (has(t, /\bonde\b.*\b(ir|tem|fica|procuro|procurar|encontro|acho|fazer)\b/)) return "UBS";
  if (priority === "AMARELO") return "UBS";
  return null;
}

const FROM_MODEL: Record<string, ServiceNeed> = {
  UBS: "UBS",
  UPA: "UPA",
  SAMU: "UPA",
  CAPS: "CAPS",
  VACINA: "UBS",
  FARMACIA: "VACINAS_REMEDIOS",
};

/** Mesma regra, depois de conhecer o nível final e a sugestão do modelo (usada só se o texto não indicou nada). */
export function resolveNeed(priority: Priority, text: string, suggestedByModel: string | null | undefined): ServiceNeed | null {
  return inferNeed(priority, text) ?? (suggestedByModel ? (FROM_MODEL[suggestedByModel] ?? null) : null);
}
