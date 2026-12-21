import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

dotenv.config({ path: path.resolve(here, "../../../config/.env") });

const num = (v: string | undefined, d: number) => (v && !Number.isNaN(Number(v)) ? Number(v) : d);

export const config = {
  isProduction: process.env.NODE_ENV === "production",

  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === "true" : process.env.NODE_ENV === "production",
  /**
   * "none" quando o front-end fica em outro site (ex.: HostGator) e a API no Render: sem isso o navegador não manda o cookie
   * de login nas chamadas à API. Exige COOKIE_SECURE=true (HTTPS). Com front e API no mesmo endereço, deixe "lax".
   */
  cookieSameSite: (process.env.COOKIE_SAMESITE === "none" ? "none" : "lax") as "none" | "lax",
  /** Endereços do front-end publicado em outro domínio (FRONTEND_URL; vírgula separa vários). Só eles podem chamar a API pelo navegador. */
  frontendOrigins: (process.env.FRONTEND_URL ?? "").split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean),
  /** Conexão do aplicativo com o PostgreSQL (no Supabase, o pooler na porta 6543). */
  databaseUrl: process.env.DATABASE_URL ?? "",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  sessionSecret: process.env.SESSION_SECRET ?? "",
  sessionTtlSeconds: num(process.env.SESSION_TTL_HOURS, 168) * 3600,
  port: num(process.env.PORT, 3001),
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-3.1-flash-lite",
  geminiTimeoutMs: num(process.env.GEMINI_TIMEOUT_MS, 15000),
  demoMode: process.env.DEMO_MODE === "true",
  region: {
    ibgeCode: process.env.REGION_IBGE_CODE ?? "330490",
    neighborhood: process.env.REGION_NEIGHBORHOOD ?? "Rio do Ouro",
    centerLat: num(process.env.REGION_CENTER_LAT, -22.888806),
    centerLng: num(process.env.REGION_CENTER_LNG, -42.988861),
  },
};
