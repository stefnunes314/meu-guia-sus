import type { ReactNode } from "react";
import type { CaseStatus, FacilityStatusValue, Priority } from "../api/types";
import { CASE_STATUS_LABEL, FACILITY_STATUS_LABEL, PRIORITY_LABEL } from "../lib";

export const btnPrimary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-2 text-base font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50";
export const btnSecondary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-base font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";
export const inputCls =
  "min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ${className}`}>{children}</section>;
}

const PRIORITY_STYLE: Record<Priority, string> = {
  VERMELHO: "bg-red-50 text-red-700 border-red-200",
  AMARELO: "bg-amber-50 text-amber-700 border-amber-200",
  VERDE: "bg-emerald-50 text-emerald-700 border-emerald-200",
};
export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-sm font-semibold ${PRIORITY_STYLE[priority]}`}>
      {priority === "VERMELHO" ? "🚨 " : ""}{PRIORITY_LABEL[priority]}
    </span>
  );
}

const FAC_STYLE: Record<FacilityStatusValue, string> = {
  DISPONIVEL: "bg-emerald-50 text-emerald-700 border-emerald-200",
  ATENCAO: "bg-amber-50 text-amber-700 border-amber-200",
  SEM_INFO: "bg-slate-100 text-slate-600 border-slate-200",
};
export function FacilityStatusBadge({ status }: { status: FacilityStatusValue }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-sm font-medium ${FAC_STYLE[status]}`}>
      {FACILITY_STATUS_LABEL[status]}
    </span>
  );
}

export function CaseStatusBadge({ status }: { status: CaseStatus }) {
  return (
    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-sm font-medium text-slate-600">
      {CASE_STATUS_LABEL[status]}
    </span>
  );
}

export function Spinner({ label = "Carregando..." }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-6 text-slate-500">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-teal-700 border-t-transparent" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-800">
      <span>{message}</span>
      {onRetry && <button className={btnSecondary} onClick={onRetry}>Tentar de novo</button>}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
      <p className="font-semibold text-slate-700">{title}</p>
      {children && <div className="mt-1 text-slate-500">{children}</div>}
    </div>
  );
}

export function Disclaimer({ className = "" }: { className?: string }) {
  return (
    <p className={`text-sm text-slate-500 ${className}`}>
      Orientação educativa e navegação no SUS. Não substitui avaliação médica e não faz diagnóstico nem prescrição.
      Em emergência, ligue <strong className="text-red-600">SAMU 192</strong>. Demonstração com perfis fictícios.
    </p>
  );
}

export function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-bold text-teal-800 sm:text-3xl">{title}</h1>
      {subtitle && <p className="mt-1 max-w-2xl text-slate-600">{subtitle}</p>}
    </div>
  );
}
