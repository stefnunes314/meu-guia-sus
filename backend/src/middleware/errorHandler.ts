import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { AuthConfigError } from "../use-cases/ports.js";

// Nunca expõe stack trace nem detalhes internos ao cliente.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  let status = 500;
  let message = "Algo deu errado. Tente novamente em instantes.";

  if (err instanceof ZodError) {
    status = 400;
    message = "Não entendi esse envio. Confira os dados e tente de novo.";
  } else if (err instanceof AuthConfigError) {
    status = 503;
    message = err.message; // texto fixo e seguro, sem detalhe de configuração
  } else if (typeof err?.status === "number" && err.status < 500) {
    status = err.status;
    message = err.message;
  }

  // Sem conteúdo de mensagens nos logs (R9.4).
  console.error("[erro]", err?.name ?? "Error", status);
  res.status(status).json({ error: message });
};
