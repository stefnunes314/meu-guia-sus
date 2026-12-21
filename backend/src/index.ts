import { config } from "./lib/config.js";
import { closeDb, prisma } from "./adapters/db.js";
import { createGeminiModel, unavailableModel } from "./lib/model.js";
import { createApp } from "./app.js";
import { createGeocoder } from "./services/geocoder.js";
import { createAuthDeps } from "./http/authRoutes.js";

const model = config.geminiApiKey
  ? createGeminiModel({ apiKey: config.geminiApiKey, model: config.geminiModel, timeoutMs: config.geminiTimeoutMs })
  : unavailableModel;

if (!config.geminiApiKey) {
  console.warn("[aviso] GEMINI_API_KEY ausente: o chat responde só com as regras de segurança e mensagens padrão.");
}

// Segredo da sessão: obrigatório em produção; fora dela cada reinício gera um novo (quem estiver logado entra de novo).
if (!config.sessionSecret) {
  if (config.isProduction) {
    console.error("[erro] Defina SESSION_SECRET (mínimo 32 caracteres) para rodar em produção.");
    process.exit(1);
  }
  console.warn("[aviso] SESSION_SECRET ausente: usando um segredo temporário. Quem estiver logado precisará entrar de novo ao reiniciar.");
}
// SameSite=None sem Secure: o navegador descarta o cookie e o login nunca "pega". Melhor falhar na subida.
if (config.cookieSameSite === "none" && !config.cookieSecure) {
  console.error("[erro] COOKIE_SAMESITE=none exige COOKIE_SECURE=true (site em HTTPS).");
  process.exit(1);
}
if (config.frontendOrigins.length) console.log(`[cors] front-end autorizado: ${config.frontendOrigins.join(", ")}`);
if (!config.googleClientId) console.warn("[aviso] GOOGLE_CLIENT_ID ausente: o login com Google fica desativado.");

const auth = createAuthDeps(prisma);

// Logs só com metadados (nível, motivos), nunca com o texto do cidadão.
const log = (event: string, data?: Record<string, unknown>) => console.log(`[${event}]`, JSON.stringify(data ?? {}));


const server = createApp({ prisma, model, geocoder: createGeocoder(prisma, fetch, log), auth, demoMode: config.demoMode, log }).listen(config.port, () => {
  // Sem host no listen, o Node aceita conexões de qualquer endereço (0.0.0.0): funciona igual no Render e na sua máquina.
  console.log(`API ouvindo na porta ${config.port}`);
});

// Encerramento limpo (docker stop, deploy): para de aceitar conexões e devolve as do banco antes de sair.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    console.log(`[${signal}] encerrando...`);
    server.close(() => void closeDb().finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}
