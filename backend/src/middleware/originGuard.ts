import type { RequestHandler } from "express";

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Trava contra CSRF: uma escrita (POST, PATCH...) vinda do navegador só passa se a página for do próprio site
 * ou de um front-end autorizado. Com o cookie em SameSite=None, outro site poderia tentar agir com o login da pessoa.
 * Pedidos sem cabeçalho Origin (curl, testes, servidor para servidor) não carregam o cookie do navegador e passam.
 */
export function originGuard(allowed: string[]): RequestHandler {
  const ok = new Set(allowed);
  return (req, res, next) => {
    const origin = req.get("origin");
    if (SAFE.has(req.method) || !origin) return next();
    if (ok.has(origin) || origin === `${req.protocol}://${req.get("host")}`) return next();
    res.status(403).json({ error: "Origem não permitida." });
  };
}
