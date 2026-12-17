import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import type { CheckinType } from "../api/types";
import { POLL_MS, useSession } from "../context/SessionContext";
import { uuid } from "../lib";
import { AgentAvatar } from "./AgentAvatar";
import { MessageBubble, type BubbleData } from "./MessageBubble";

interface Pending {
  clientMessageId: string;
  profileId: string;
  text: string;
  image: File | null;
  audio: Blob | null;
  previewUrl: string | null;
  createdAt: string;
  status: "sending" | "failed";
}

const CHIPS = ["Onde tem UBS perto?", "Acompanhar rotina", "Dúvida sobre receita"];
const MAX_IMAGE = 5 * 1024 * 1024;
const MAX_AUDIO = 10 * 1024 * 1024;
const FRIENDLY_FAIL = "Não consegui enviar agora. Tente de novo ou envie só por texto.";

export function ChatPanel() {
  const { profile, profiles, setProfileId, closeChat, draft, clearDraft, outbox, clearOutbox, unreadByProfile } = useSession();
  const qc = useQueryClient();
  const profileId = profile?.id ?? "";

  const { data, isError, refetch } = useQuery({
    queryKey: ["messages", profileId],
    queryFn: () => api.messages(profileId),
    enabled: !!profileId,
    refetchInterval: POLL_MS,
    select: (d) => d.messages,
  });
  const server = data ?? [];

  const [pending, setPending] = useState<Pending[]>([]);
  const [text, setText] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [audio, setAudio] = useState<Blob | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [menu, setMenu] = useState(false);
  const [checkinBusy, setCheckinBusy] = useState(false);
  const recRef = useRef<MediaRecorder | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const outboxSent = useRef(false);

  useEffect(() => {
    if (draft) { setText(draft); clearDraft(); }
  }, [draft, clearDraft]);

  useEffect(() => {
    if (!outbox) { outboxSent.current = false; return; }
    if (!profileId || outboxSent.current) return;
    outboxSent.current = true; // evita envio duplo no StrictMode
    const q = outbox; clearOutbox(); send(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outbox, profileId]);

  const serverIds = new Set(server.map((m) => m.clientMessageId).filter(Boolean));
  const visiblePending = pending.filter((p) => p.profileId === profileId && !serverIds.has(p.clientMessageId));
  const bubbles: BubbleData[] = [
    ...server.map((m) => ({ ...m, key: m.id })),
    ...visiblePending.map((p): BubbleData => ({
      key: p.clientMessageId, author: "CIDADAO", createdAt: p.createdAt, state: p.status,
      text: p.text || (p.image ? "📷 Imagem" : "🎤 Áudio"),
      mediaType: p.image ? "IMAGE" : p.audio ? "AUDIO" : null, mediaUrl: p.previewUrl,
    })),
  ];
  const sending = visiblePending.some((p) => p.status === "sending");

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [bubbles.length, sending]);

  async function deliver(p: Pending) {
    setPending((list) => list.map((x) => (x.clientMessageId === p.clientMessageId ? { ...x, status: "sending" } : x)));
    try {
      // Mesmo clientMessageId em toda nova tentativa: o back-end ignora duplicatas.
      await api.sendMessage({ profileId: p.profileId, clientMessageId: p.clientMessageId, text: p.text, image: p.image, audio: p.audio });
      await qc.invalidateQueries({ queryKey: ["messages", p.profileId] });
      setPending((list) => list.filter((x) => x.clientMessageId !== p.clientMessageId));
      qc.invalidateQueries({ queryKey: ["wallet"] });
      qc.invalidateQueries({ queryKey: ["cases"] });
    } catch {
      setPending((list) => list.map((x) => (x.clientMessageId === p.clientMessageId ? { ...x, status: "failed" } : x)));
      setNotice(FRIENDLY_FAIL);
    }
  }

  function send(override?: string) {
    const body = (override ?? text).trim();
    if (!profileId || (!body && !image && !audio)) return;
    const media = image ?? audio;
    const p: Pending = {
      clientMessageId: uuid(), profileId, text: body, image, audio,
      previewUrl: media ? URL.createObjectURL(media) : null, createdAt: new Date().toISOString(), status: "sending",
    };
    setPending((l) => [...l, p]);
    setText(""); setImage(null); setAudio(null); setNotice(null);
    void deliver(p);
  }

  function pickImage(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) return setNotice("Escolha um arquivo de imagem.");
    if (f.size > MAX_IMAGE) return setNotice("A imagem é grande demais. Envie uma de até 5 MB.");
    setNotice(null); setImage(f);
  }
  function pickAudio(f: Blob | undefined) {
    if (!f) return;
    if (f.size > MAX_AUDIO) return setNotice("O áudio é grande demais. Grave um mais curto.");
    setNotice(null); setAudio(f);
  }

  async function toggleRecord() {
    if (recording) { recRef.current?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        pickAudio(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
      };
      recRef.current = rec; rec.start(); setRecording(true);
    } catch {
      setNotice("Não consegui usar o microfone. Você pode anexar um arquivo de áudio ou escrever.");
    }
  }

  async function checkin(type: CheckinType) {
    setMenu(false); setCheckinBusy(true);
    try {
      await api.checkin(profileId, type);
      await qc.invalidateQueries({ queryKey: ["messages", profileId] });
    } catch { setNotice("Não consegui simular o check-in agora. Tente de novo."); }
    finally { setCheckinBusy(false); }
  }

  const empty = bubbles.length === 0;

  return (
    <div role="dialog" aria-label="Chat com o Agente Comunitário"
      className="fixed inset-x-3 bottom-40 z-50 flex h-[min(40rem,calc(100dvh-11rem))] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-slate-50 shadow-2xl md:bottom-24 md:h-[min(40rem,calc(100dvh-7.5rem))] md:inset-x-auto md:right-6 md:w-[26rem]">
      <header className="flex items-center gap-3 bg-teal-800 px-4 py-3 text-white">
        <AgentAvatar size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold leading-tight">Agente Comunitário</p>
          <p className="flex items-center gap-1.5 text-xs text-teal-100">
            <span className={`h-2 w-2 rounded-full ${isError ? "bg-amber-300" : "bg-emerald-300"}`} />
            {isError ? "Reconectando..." : "Online"}
          </p>
        </div>
        <div className="relative">
          <button onClick={() => setMenu((v) => !v)} aria-expanded={menu}
            className="min-h-11 shrink-0 rounded-xl bg-teal-700 px-3 text-sm font-semibold hover:bg-teal-600 disabled:opacity-50" disabled={checkinBusy}>
            <span className="hidden sm:inline">Simular </span>Check-in<span className="sr-only sm:hidden">simulado</span>
          </button>
          {menu && (
            <div className="absolute right-0 top-12 z-10 w-52 rounded-xl border border-slate-200 bg-white p-1 text-slate-800 shadow-lg">
              <button className="block min-h-11 w-full rounded-lg px-3 text-left hover:bg-slate-50" onClick={() => checkin("CRONICO")}>Acompanhamento crônico</button>
              <button className="block min-h-11 w-full rounded-lg px-3 text-left hover:bg-slate-50" onClick={() => checkin("POS_TRATAMENTO")}>Pós-tratamento</button>
            </div>
          )}
        </div>
        <button onClick={closeChat} aria-label="Fechar chat" className="grid h-11 w-11 place-items-center rounded-xl text-xl hover:bg-teal-700">✕</button>
      </header>

      <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-2">
        <label htmlFor="chat-profile" className="text-sm text-slate-500">Conversando como</label>
        <select id="chat-profile" value={profileId} onChange={(e) => setProfileId(e.target.value)}
          className="min-h-10 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-sm font-medium">
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}{p.bond ? ` · ${p.bond}` : ""}{unreadByProfile[p.id] ? ` (${unreadByProfile[p.id]} nova)` : ""}
            </option>
          ))}
        </select>
      </div>

      <p className="bg-amber-50 px-4 py-1.5 text-xs text-amber-800">
        Oriento e ajudo a navegar no SUS. Não substituo avaliação médica, não diagnostico nem indico remédio. Emergência: <strong>SAMU 192</strong>.
      </p>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4" aria-live="polite">
        {isError && !data && (
          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            Não consegui carregar a conversa. <button className="font-semibold underline" onClick={() => refetch()}>Tentar de novo</button>
          </div>
        )}
        {empty && !isError && <p className="m-auto text-center text-slate-500">Escreva, grave um áudio ou envie uma foto.</p>}
        {bubbles.map((b) => {
          const p = pending.find((x) => x.clientMessageId === b.key);
          return <MessageBubble key={b.key} m={b} onRetry={p && p.status === "failed" ? () => void deliver(p) : undefined} />;
        })}
        {sending && (
          <div className="mr-auto flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-slate-500" role="status">
            <span className="flex gap-1"><i className="h-2 w-2 animate-bounce rounded-full bg-teal-600" /><i className="h-2 w-2 animate-bounce rounded-full bg-teal-600 [animation-delay:120ms]" /><i className="h-2 w-2 animate-bounce rounded-full bg-teal-600 [animation-delay:240ms]" /></span>
            Pensando...
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="border-t border-slate-200 bg-white p-3">
        <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
          {CHIPS.map((c) => (
            <button key={c} onClick={() => setText(c)} className="min-h-9 shrink-0 rounded-full border border-teal-200 bg-teal-50 px-3 text-sm text-teal-800 hover:bg-teal-100">{c}</button>
          ))}
        </div>
        {notice && <p role="alert" className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{notice}</p>}
        {(image || audio) && (
          <div className="mb-2 flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 text-sm">
            <span className="flex-1 truncate">{image ? `📷 ${image.name}` : "🎤 Áudio pronto para enviar"}</span>
            <button className="min-h-9 px-2 font-semibold text-slate-600" onClick={() => { setImage(null); setAudio(null); }} aria-label="Remover anexo">Remover</button>
          </div>
        )}
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <label className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-xl border border-slate-200 text-lg hover:bg-slate-50" title="Anexar imagem">
            <span aria-hidden>📷</span><span className="sr-only">Anexar imagem</span>
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => { pickImage(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          <button type="button" onClick={toggleRecord} aria-pressed={recording} title={recording ? "Parar gravação" : "Gravar áudio"}
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border text-lg ${recording ? "animate-pulse border-red-300 bg-red-50" : "border-slate-200 hover:bg-slate-50"}`}>
            <span aria-hidden>{recording ? "⏹" : "🎤"}</span><span className="sr-only">{recording ? "Parar gravação" : "Gravar áudio"}</span>
          </button>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} placeholder="Mensagem"
            aria-label="Mensagem" maxLength={1000}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            className="max-h-28 min-h-11 flex-1 resize-none rounded-xl border border-slate-200 px-3 py-2.5 text-base" />
          <button type="submit" disabled={!text.trim() && !image && !audio}
            className="min-h-11 rounded-xl bg-teal-700 px-4 font-semibold text-white hover:bg-teal-800 disabled:opacity-50">Enviar</button>
        </form>
        <label className="mt-1 inline-block cursor-pointer text-xs text-slate-500 underline">
          ou anexar arquivo de áudio
          <input type="file" accept="audio/*" className="sr-only" onChange={(e) => { pickAudio(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      </div>
    </div>
  );
}
