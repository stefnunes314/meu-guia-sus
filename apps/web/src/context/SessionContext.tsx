import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { ChatMessage, Profile } from "../api/types";

export const POLL_MS = 4000;
const TEAM_AUTHORS = new Set(["EQUIPE", "CHECKIN", "CAMPANHA"]);
const seenKey = (id: string) => `cuidasus:seen:${id}`;
const getSeen = (id: string) => localStorage.getItem(seenKey(id)) ?? "1970-01-01T00:00:00.000Z";

interface Session {
  profiles: Profile[];
  profile: Profile | null;
  setProfileId: (id: string) => void;
  chatOpen: boolean;
  openChat: (opts?: { draft?: string; send?: string; profileId?: string }) => void;
  closeChat: () => void;
  draft: string;
  clearDraft: () => void;
  outbox: string;
  clearOutbox: () => void;
  unreadTotal: number;
  unreadByProfile: Record<string, number>;
  profilesError: boolean;
}

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const profilesQ = useQuery({ queryKey: ["profiles"], queryFn: api.profiles, select: (d) => d.profiles });
  const profiles = profilesQ.data ?? [];
  const [profileId, setProfileIdState] = useState<string | null>(() => localStorage.getItem("cuidasus:profile"));
  const [chatOpen, setChatOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [outbox, setOutbox] = useState("");
  const [seenTick, setSeenTick] = useState(0);

  const profile = profiles.find((p) => p.id === profileId) ?? profiles[0] ?? null;

  const setProfileId = useCallback((id: string) => {
    localStorage.setItem("cuidasus:profile", id);
    setProfileIdState(id);
  }, []);

  const msgQs = useQueries({
    queries: profiles.map((p) => ({
      queryKey: ["messages", p.id],
      queryFn: () => api.messages(p.id),
      refetchInterval: POLL_MS,
      select: (d: { messages: ChatMessage[] }) => d.messages,
    })),
  });

  // Enquanto o chat está aberto no perfil ativo, tudo conta como lido.
  const activeMsgs = msgQs[profiles.findIndex((p) => p.id === profile?.id)]?.data;
  const latest = activeMsgs?.length ? activeMsgs[activeMsgs.length - 1].createdAt : null;
  useEffect(() => {
    if (chatOpen && profile && latest) {
      localStorage.setItem(seenKey(profile.id), latest);
      setSeenTick((t) => t + 1);
    }
  }, [chatOpen, profile, latest]);

  const unreadByProfile = useMemo(() => {
    const out: Record<string, number> = {};
    profiles.forEach((p, i) => {
      const seen = getSeen(p.id);
      out[p.id] = (msgQs[i]?.data ?? []).filter((m) => TEAM_AUTHORS.has(m.author) && m.createdAt > seen).length;
    });
    return out;
    // seenTick força o recálculo após marcar como lido
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profiles, msgQs.map((q) => q.dataUpdatedAt).join(","), seenTick]);

  const unreadTotal = Object.values(unreadByProfile).reduce((a, b) => a + b, 0);

  const openChat = useCallback((opts?: { draft?: string; send?: string; profileId?: string }) => {
    if (opts?.profileId) setProfileId(opts.profileId);
    else if (!opts?.draft && !opts?.send && profile && !unreadByProfile[profile.id]) {
      // Sem contexto específico: vai para o perfil que tem mensagem nova da equipe.
      const withNews = profiles.find((p) => unreadByProfile[p.id] > 0);
      if (withNews) setProfileId(withNews.id);
    }
    if (opts?.draft) setDraft(opts.draft);
    if (opts?.send) setOutbox(opts.send);
    setChatOpen(true);
  }, [setProfileId, profile, profiles, unreadByProfile]);

  const value: Session = {
    profiles, profile, setProfileId, chatOpen, openChat, closeChat: () => setChatOpen(false),
    draft, clearDraft: () => setDraft(""), outbox, clearOutbox: () => setOutbox(""), unreadTotal, unreadByProfile, profilesError: profilesQ.isError,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession fora do SessionProvider");
  return v;
}
