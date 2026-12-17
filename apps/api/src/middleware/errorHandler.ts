import type { ErrorRequestHandler } from "express";

// Nunca expõe stack trace nem detalhes internos ao cliente.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const status = typeof err?.status === "number" ? err.status : 500;
  console.error("[erro]", err?.name ?? "Error", status); // sem conteúdo de mensagens (R9.4)
  res.status(status).json({
    error: status >= 500 ? "Algo deu errado. Tente novamente em instantes." : err.message,
  });
};
