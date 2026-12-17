import type { CaseStatus, FacilityStatusValue, FacilityType, Priority } from "./api/types";

export const uuid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");

export const PRIORITY_LABEL: Record<Priority, string> = {
  VERMELHO: "Urgência", AMARELO: "Prioritário", VERDE: "Rotina",
};
export const PRIORITY_COLOR: Record<Priority, string> = {
  VERMELHO: "#dc2626", AMARELO: "#d97706", VERDE: "#059669",
};
export const CASE_STATUS_LABEL: Record<CaseStatus, string> = {
  ABERTO: "Aberto", EM_ACOMPANHAMENTO: "Em acompanhamento", RESOLVIDO: "Resolvido",
};
export const FACILITY_STATUS_LABEL: Record<FacilityStatusValue, string> = {
  DISPONIVEL: "Disponível", ATENCAO: "Atenção / Fila / Restrição", SEM_INFO: "Sem informação atualizada",
};
export const FACILITY_TYPE_LABEL: Record<FacilityType, string> = {
  UBS: "UBS / Atenção Básica", UPA: "UPA / Urgência", HOSPITAL: "Hospital", CAPS: "CAPS / Saúde Mental", FARMACIA: "Farmácia",
};
export const NEED_OPTIONS = [
  { value: "", label: "Qualquer serviço" },
  { value: "UBS", label: "Atenção Básica / UBS" },
  { value: "UPA", label: "Urgência / UPA" },
  { value: "CAPS", label: "Saúde Mental / CAPS" },
  { value: "VACINAS_REMEDIOS", label: "Vacinas e Remédios" },
] as const;
