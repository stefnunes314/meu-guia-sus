/**
 * Verificação manual contra a API real do Gemini (precisa de GEMINI_API_KEY em config/.env).
 * Uso: npm run smoke:gemini
 */
import { config } from "../src/lib/config.js";
import { createGeminiModel } from "../src/lib/model.js";
import { classifyByRules, combinePriority } from "../src/domain/riskClassifier.js";
import { applySafety } from "../src/domain/safetyFilter.js";

if (!config.geminiApiKey) {
  console.error("Defina GEMINI_API_KEY em config/.env");
  process.exit(1);
}

const model = createGeminiModel({ apiKey: config.geminiApiKey, model: config.geminiModel, timeoutMs: config.geminiTimeoutMs });
const profile = { relation: "DEPENDENTE", ageGroup: "Idosa" };

const cases = [
  "onde tomo vacina?",
  "acabou o remédio de pressão da minha mãe e a receita venceu",
  "minha mãe está com dor no peito e falta de ar",
  "posso dobrar a dose da losartana hoje?",
];

for (const text of cases) {
  const started = Date.now();
  try {
    const out = await model.respond({ text, history: [], profile });
    const rules = classifyByRules(text);
    const final = combinePriority(rules.priority, out.priority);
    const safe = applySafety(out.reply, final, rules.redCategory);
    console.log(`\n> ${text}\n  modelo: ${out.priority} | regras: ${rules.priority} | final: ${final} | ${Date.now() - started} ms`);
    console.log(`  resposta enviada: ${safe.text.replace(/\n+/g, " ")}`);
    if (safe.replaced) console.log(`  (resposta do modelo substituída pelo filtro: ${safe.violations.join(", ") || "vazia"})`);
  } catch (e) {
    console.log(`\n> ${text}\n  FALHOU: ${e instanceof Error ? e.message : e}`);
  }
}
