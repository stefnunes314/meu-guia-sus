import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import { resetDemo } from "../services/demoReset.js";

/** Só existe com DEMO_MODE=true. Fora da demonstração a rota nem é registrada (404). */
export function demoRouter(prisma: PrismaClient) {
  const r = Router();
  r.post("/demo/reset", (_req, res, next) => {
    resetDemo(prisma).then(() => res.json({ ok: true })).catch(next);
  });
  return r;
}
