import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import type { PrismaClient } from "@prisma/client";
import { config } from "./lib/config.js";
import type { AgentModel } from "./lib/model.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { originGuard } from "./middleware/originGuard.js";
import { chatRouter } from "./routes/chat.js";
import { demoRouter } from "./routes/demo.js";
import { facilitiesRouter } from "./routes/facilities.js";
import { walletRouter } from "./routes/wallet.js";
import { profilesRouter } from "./routes/profiles.js";
import { anonContactId, clearContactCookie, createContactDeps, type ContactDeps } from "./http/contacts.js";
import { linkContactToUser } from "./services/accountLinkService.js";
import { authRouter, createAuthDeps, type AuthDeps } from "./http/authRoutes.js";
import type { Geocoder } from "./services/geocoder.js";

export interface AppDeps {
  prisma: PrismaClient;
  model: AgentModel;
  geocoder: Geocoder;
  /** Autenticação. Se faltar, monta a versão real a partir da configuração. */
  auth?: AuthDeps;
  /** Identificação anônima do navegador (cookie), dona dos perfis criados nele. */
  contacts?: ContactDeps;
  /** Habilita POST /api/demo/reset. */
  demoMode?: boolean;
  /** Front-ends em outro domínio que podem chamar a API (padrão: FRONTEND_URL). */
  frontendOrigins?: string[];
  /** Requisições de escrita por minuto, por IP. */
  writeLimitPerMinute?: number;
  log?: (event: string, data?: Record<string, unknown>) => void;
}

export function createApp(deps: AppDeps) {
  const app = express();
  // Atrás de proxy (Render, Railway...) o IP real vem no cabeçalho; sem isso o limite de requisições conta o proxy inteiro.
  if (config.isProduction) app.set("trust proxy", 1);
  const auth = deps.auth ?? createAuthDeps(deps.prisma);
  const contacts = deps.contacts ?? createContactDeps();
  // Front-end publicado em outro domínio (ex.: HostGator). O de desenvolvimento usa o proxy do Vite e não precisa disso.
  const origins = deps.frontendOrigins ?? [...config.frontendOrigins, ...(config.isProduction ? [] : ["http://localhost:5173"])];
  // Com front em outro domínio, as respostas da API precisam poder ser usadas por ele (o CORS continua decidindo quem lê).
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: origins.length ? "cross-origin" : "same-origin" } }));
  app.use("/api", cors({ origin: origins, credentials: true }));
  app.use("/api", originGuard(origins));
  app.use(express.json({ limit: "100kb" }));

  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

  const writeLimiter = rateLimit({
    windowMs: 60_000,
    limit: deps.writeLimitPerMinute ?? 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Muitas mensagens em pouco tempo. Aguarde um instante e tente de novo." },
  });
  app.post("/api/chat/*", writeLimiter);
  app.post("/api/profiles", writeLimiter);

  const chat = chatRouter({ ...deps, contacts, auth });
  app.use("/api", chat);
  app.use("/api", facilitiesRouter(deps));
  app.use("/api", authRouter(auth, {
    // Ao entrar, os perfis criados antes do login passam a ser da conta.
    afterLogin: async ({ userId, req, res }) => {
      const anon = await anonContactId(deps.prisma, contacts, req);
      await linkContactToUser(deps.prisma, userId, anon);
      if (anon) clearContactCookie(res, contacts);
    },
  }));
  app.use("/api", profilesRouter({ prisma: deps.prisma, contacts, auth }));
  app.use("/api", walletRouter(deps.prisma, auth, contacts));
  if (deps.demoMode) app.use("/api", demoRouter(deps.prisma));


  // Em produção, serve o build do React no mesmo serviço.
  const here = path.dirname(fileURLToPath(import.meta.url));
  const webDist = path.resolve(here, "../../frontend/dist");
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(webDist, "index.html")));
  }

  app.use(errorHandler);
  return app;
}
