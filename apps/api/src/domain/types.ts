import { z } from "zod";

export const PRIORITIES = ["VERMELHO", "AMARELO", "VERDE"] as const;
export const CASE_STATUSES = ["ABERTO", "EM_ACOMPANHAMENTO", "RESOLVIDO"] as const;
export const FACILITY_STATUSES = ["DISPONIVEL", "ATENCAO", "SEM_INFO"] as const;
export const AUTHORS = ["CIDADAO", "AGENTE", "CHECKIN", "EQUIPE", "CAMPANHA"] as const;

export const PrioritySchema = z.enum(PRIORITIES);
export type Priority = z.infer<typeof PrioritySchema>;

export const priorityRank: Record<Priority, number> = { VERMELHO: 0, AMARELO: 1, VERDE: 2 };
