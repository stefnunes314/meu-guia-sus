import type { Facility } from "../api/types";
import { FACILITY_TYPE_LABEL, fmtDateTime } from "../lib";
import { FacilityStatusBadge } from "./ui";

export function FacilityCard({ f, selected, onSelect }: { f: Facility; selected?: boolean; onSelect?: () => void }) {
  return (
    <article
      onClick={onSelect}
      className={`cursor-pointer rounded-2xl border bg-white p-4 shadow-sm transition ${selected ? "border-teal-700 ring-2 ring-teal-700/20" : "border-slate-200 hover:border-teal-300"}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-slate-900">{f.name}</h3>
          <p className="text-sm font-medium text-teal-700">{FACILITY_TYPE_LABEL[f.type]}</p>
        </div>
        {f.distanceKm != null && <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-sm text-slate-600">≈ {f.distanceKm.toString().replace(".", ",")} km</span>}
      </div>
      <p className="mt-2 text-sm text-slate-600">{f.address}{f.neighborhood ? ` · ${f.neighborhood}` : ""}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <FacilityStatusBadge status={f.status} />
        {f.statusUpdatedAt && <span className="text-xs text-slate-500">atualizado {fmtDateTime(f.statusUpdatedAt)}</span>}
      </div>
      {f.note && <p className="mt-2 text-sm text-slate-600">Observação da equipe: {f.note}</p>}
    </article>
  );
}
