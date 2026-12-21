import type { Request, RequestHandler, Response } from "express";

/** Express 4 não captura erros de handlers async sozinho: encaminha a rejeição para o errorHandler. */
export const asyncHandler = (fn: (req: Request, res: Response) => Promise<void>): RequestHandler => (req, res, next) => {
  fn(req, res).catch(next);
};
