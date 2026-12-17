import type { Author, ChatMessage } from "../api/types";
import { fmtDateTime } from "../lib";

const STYLE: Record<Author, { wrap: string; label: string | null }> = {
  CIDADAO: { wrap: "ml-auto bg-teal-700 text-white", label: null },
  AGENTE: { wrap: "mr-auto bg-white border border-slate-200 text-slate-800", label: "Agente" },
  CHECKIN: { wrap: "mr-auto bg-teal-50 border border-teal-200 text-slate-800", label: "Check-in ativo" },
  EQUIPE: { wrap: "mr-auto bg-sky-50 border border-sky-200 text-slate-800", label: "Equipe Territorial (via painel)" },
  CAMPANHA: { wrap: "mr-auto bg-emerald-50 border border-emerald-200 text-slate-800", label: "Campanha preventiva" },
};

export interface BubbleData extends Pick<ChatMessage, "author" | "text" | "mediaType" | "mediaUrl" | "priority" | "createdAt"> {
  key: string;
  state?: "sending" | "failed";
}

export function MessageBubble({ m, onRetry }: { m: BubbleData; onRetry?: () => void }) {
  const s = STYLE[m.author];
  const urgent = m.author === "AGENTE" && m.priority === "VERMELHO";
  return (
    <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 shadow-sm ${s.wrap} ${urgent ? "!border-red-300 !bg-red-50" : ""} ${m.state === "sending" ? "opacity-70" : ""}`}>
      {s.label && <p className={`mb-0.5 text-xs font-semibold ${urgent ? "text-red-700" : "text-teal-700"}`}>{s.label}</p>}
      {m.mediaType === "IMAGE" && m.mediaUrl && (
        <img src={m.mediaUrl} alt="Imagem enviada" className="mb-2 max-h-48 rounded-lg" />
      )}
      {m.mediaType === "AUDIO" && m.mediaUrl && (
        <audio controls src={m.mediaUrl} className="mb-2 max-w-full" aria-label="Áudio enviado" />
      )}
      <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{m.text}</p>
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
