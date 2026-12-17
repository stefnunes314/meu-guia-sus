import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import { useEffect } from "react";
import "leaflet/dist/leaflet.css";
import type { CaseItem, Facility, FacilityStatusValue } from "../api/types";
import { FACILITY_STATUS_LABEL, FACILITY_TYPE_LABEL, PRIORITY_COLOR, PRIORITY_LABEL } from "../lib";

const STATUS_COLOR: Record<FacilityStatusValue, string> = {
  DISPONIVEL: "#059669", ATENCAO: "#d97706", SEM_INFO: "#64748b",
};

function Recenter({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();
  useEffect(() => { map.setView(center, zoom); }, [map, center, zoom]);
  return null;
}

interface Props {
  center: { lat: number; lng: number };
  facilities: Facility[];
  cases?: CaseItem[];
  selectedId?: string | null;
  onSelectFacility?: (id: string) => void;
  height?: string;
  zoom?: number;
}

export function FacilityMap({ center, facilities, cases = [], selectedId, onSelectFacility, height = "28rem", zoom = 13 }: Props) {
  const c: [number, number] = [center.lat, center.lng];
  return (
    <div className="isolate overflow-hidden rounded-2xl border border-slate-200" style={{ height }}>
      <MapContainer center={c} zoom={zoom} scrollWheelZoom={false} style={{ height: "100%", width: "100%" }}>
        <Recenter center={c} zoom={zoom} />
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {facilities.map((f) => (
          <CircleMarker
            key={f.id}
            center={[f.lat, f.lng]}
            radius={selectedId === f.id ? 11 : 8}
            pathOptions={{ color: "#0f766e", weight: selectedId === f.id ? 4 : 2, fillColor: STATUS_COLOR[f.status], fillOpacity: 0.9 }}
            eventHandlers={{ click: () => onSelectFacility?.(f.id) }}
          >
            <Popup>
              <strong>{f.name}</strong><br />
              {FACILITY_TYPE_LABEL[f.type]}<br />
              {FACILITY_STATUS_LABEL[f.status]}
            </Popup>
          </CircleMarker>
        ))}
        {cases.filter((k) => k.lat != null && k.lng != null && k.status !== "RESOLVIDO").map((k) => (
          <CircleMarker
            key={k.id}
            center={[k.lat as number, k.lng as number]}
            radius={10}
            pathOptions={{ color: "#fff", weight: 2, fillColor: PRIORITY_COLOR[k.priority], fillOpacity: 1 }}
          >
            <Popup>
              <strong>{PRIORITY_LABEL[k.priority]}</strong> · {k.profileName}<br />{k.summary}
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
