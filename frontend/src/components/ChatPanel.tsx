import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { POLL_MS, useSession } from "../context/SessionContext";
import { uuid } from "../lib";
import { Plus } from "lucide-react";
import { AgentAvatar } from "./AgentAvatar";
import { ProfileForm } from "./ProfileForm";
import { Spinner } from "./ui";
import { MessageBubble, type BubbleData } from "./MessageBubble";

interface Pending {
  clientMessageId: string;
  profileId: string;
  text: string;
  createdAt: string;
  status: "sending" | "failed";
}

const CHIPS = ["Onde tem UBS perto?", "Acompanhar rotina", "Dúvida sobre receita"];
const FRIENDLY_FAIL = "Não consegui enviar agora. Tente de novo.";

export function ChatPanel() {
  const { profile, profiles, setProfileId, closeChat, draft, clearDraft, outbox, clearOutbox, creatingProfile, startCreatingProfile, profilesLoading } = useSession();
  const { status: authStatus, openLogin } = useAuth();
  // Sem perfil não há conversa: primeiro a pessoa cria o dela.
  const showForm = profiles.length === 0 || creatingProfile;
  const qc = useQueryClient();
  const navigate = useNavigate();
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
  const [notice, setNotice] = useState<string | null>(null);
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
      text: p.text,
    })),
  ];
  const sending = visiblePending.some((p) => p.status === "sending");

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [bubbles.length, sending]);

  async function deliver(p: Pending) {
    setPending((list) => list.map((x) => (x.clientMessageId === p.clientMessageId ? { ...x, status: "sending" } : x)));
    try {
      // Mesmo clientMessageId em toda nova tentativa: o back-end ignora duplicatas.
      await api.sendMessage({ profileId: p.profileId, clientMessageId: p.clientMessageId, text: p.text });
      await qc.invalidateQueries({ queryKey: ["messages", p.profileId] });
      setPending((list) => list.filter((x) => x.clientMessageId !== p.clientMessageId));
      qc.invalidateQueries({ queryKey: ["wallet"] });
    } catch {
      setPending((list) => list.map((x) => (x.clientMessageId === p.clientMessageId ? { ...x, status: "failed" } : x)));
      setNotice(FRIENDLY_FAIL);
    }
  }

  function send(override?: string) {
    const body = (override ?? text).trim();
    if (!profileId || !body) return;
    const p: Pending = { clientMessageId: uuid(), profileId, text: body, createdAt: new Date().toISOString(), status: "sending" };
    setPending((l) => [...l, p]);
    setText(""); setNotice(null);
    void deliver(p);
  }


  const empty = bubbles.length === 0;

  /** Leva ao mapa do nosso site, já filtrado pelo tipo de unidade e pelo bairro do perfil. */
  function openMap(tipo: string) {
    const q = new URLSearchParams({ tipo });
    if (profile?.neighborhood) q.set("busca", profile.neighborhood);
    navigate(`/onde-ir?${q}`);
    closeChat();
  }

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
        <button onClick={closeChat} aria-label="Fechar chat" className="grid h-11 w-11 place-items-center rounded-xl text-xl hover:bg-teal-700">✕</button>
      </header>

      {!showForm && (
      <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-2">
        <label htmlFor="chat-profile" className="text-sm text-slate-500">Conversando como</label>
        <select id="chat-profile" value={profileId} onChange={(e) => setProfileId(e.target.value)}
          className="min-h-10 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-sm font-medium">
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}{p.bond ? ` · ${p.bond}` : ""}
            </option>
          ))}
        </select>
        <button onClick={startCreatingProfile} aria-label="Adicionar perfil" title="Adicionar perfil"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">
          <Plus size={16} aria-hidden />
        </button>
      </div>
      )}
      {authStatus === "anon" && profiles.length > 0 && !showForm && (
        <p className="border-b border-teal-100 bg-teal-50 px-4 py-1.5 text-xs text-teal-900">
          Perfis salvos só neste navegador.{" "}
          <button className="font-semibold underline" onClick={() => openLogin("Entre com o Google para guardar seus perfis e abrir em outro aparelho.")}>
            Entrar para guardar
          </button>
        </p>
      )}
      <p className="bg-amber-50 px-4 py-1.5 text-xs text-amber-800">
        Oriento e ajudo a navegar no SUS. Não substituo avaliação médica, não diagnostico nem indico remédio. Emergência: <strong>SAMU 192</strong>.
      </p>

      {profilesLoading ? (
        <div className="flex-1 px-4"><Spinner label="Carregando..." /></div>
      ) : showForm ? (
        <div className="flex-1 overflow-y-auto"><ProfileForm /></div>
      ) : (
        <>
      <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4" aria-live="polite">
        {isError && !data && (
          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            Não consegui carregar a conversa. <button className="font-semibold underline" onClick={() => refetch()}>Tentar de novo</button>
          </div>
        )}
        {empty && !isError && <p className="m-auto text-center text-slate-500">Escreva sua mensagem.</p>}
        {bubbles.map((b) => {
          const p = pending.find((x) => x.clientMessageId === b.key);
          return (
            <MessageBubble key={b.key} m={b} onRetry={p && p.status === "failed" ? () => void deliver(p) : undefined}
              onOpenMap={b.serviceType ? () => openMap(b.serviceType!) : undefined} />
          );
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
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} placeholder="Mensagem"
            aria-label="Mensagem" maxLength={1000}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            className="max-h-28 min-h-11 flex-1 resize-none rounded-xl border border-slate-200 px-3 py-2.5 text-base" />
          <button type="submit" disabled={!text.trim()}
            className="min-h-11 rounded-xl bg-teal-700 px-4 font-semibold text-white hover:bg-teal-800 disabled:opacity-50">Enviar</button>
        </form>
      </div>
        </>
      )}
    </div>
  );
}
