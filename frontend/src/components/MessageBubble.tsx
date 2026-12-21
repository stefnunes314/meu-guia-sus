import type { Author, ChatMessage } from "../api/types";
import { MapPin } from "lucide-react";
import { fmtDateTime } from "../lib";

const STYLE: Record<Author, { wrap: string; label: string | null }> = {
  CIDADAO: { wrap: "ml-auto bg-teal-700 text-white", label: null },
  AGENTE: { wrap: "mr-auto bg-white border border-slate-200 text-slate-800", label: "Agente" },
};

export interface BubbleData extends Pick<ChatMessage, "author" | "text" | "priority" | "serviceType" | "createdAt"> {
  key: string;
  state?: "sending" | "failed";
}

export function MessageBubble({ m, onRetry, onOpenMap }: { m: BubbleData; onRetry?: () => void; onOpenMap?: () => void }) {
  const s = STYLE[m.author];
  const urgent = m.author === "AGENTE" && m.priority === "VERMELHO";
  return (
    <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 shadow-sm ${s.wrap} ${urgent ? "!border-red-300 !bg-red-50" : ""} ${m.state === "sending" ? "opacity-70" : ""}`}>
      {s.label && <p className={`mb-0.5 text-xs font-semibold ${urgent ? "text-red-700" : "text-teal-700"}`}>{s.label}</p>}
      <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{m.text}</p>
      {m.author === "AGENTE" && m.serviceType && onOpenMap && (
        <button onClick={onOpenMap}
          className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 text-sm font-semibold text-teal-800 hover:bg-teal-100">
          <MapPin size={15} aria-hidden /> Ver no mapa
        </button>
      )}
      <p className={`mt-1 text-xs ${m.author === "CIDADAO" ? "text-teal-100" : "text-slate-400"}`}>
        {m.state === "sending" ? "Enviando..." : m.state === "failed" ? "Não enviada" : fmtDateTime(m.createdAt)}
      </p>
      {m.state === "failed" && onRetry && (
        <button onClick={onRetry} className="mt-1 min-h-9 rounded-lg bg-white px-3 text-sm font-semibold text-teal-800">
          Tentar de novo
        </button>
      )}
    </div>
  );
}
