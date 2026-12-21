import { Router } from "express";
import { z } from "zod";
import { asyncHandler as a } from "../lib/async.js";
import { RIGHTS } from "../domain/rights.js";
import { searchFacilities, type SearchDeps } from "../services/facilityService.js";

const Query = z.object({
  cep: z.string().max(20).optional(),
  bairro: z.string().max(80).optional(),
  tipo: z.enum(["UBS", "UPA", "CAPS", "VACINAS_REMEDIOS"]).optional(),
});


export function facilitiesRouter(deps: SearchDeps) {
  const r = Router();

  r.get("/facilities", a(async (req, res) => {
    res.json(await searchFacilities(deps, Query.parse(req.query)));
  }));

  r.get("/rights", (_req, res) => {
    res.json({ rights: RIGHTS });
  });


  return r;
}
