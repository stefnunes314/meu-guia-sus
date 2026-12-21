import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import type { Profile } from "../api/types";

export const POLL_MS = 4000;

interface Session {
  profiles: Profile[];
  profile: Profile | null;
  setProfileId: (id: string) => void;
  chatOpen: boolean;
  openChat: (opts?: { draft?: string; send?: string; profileId?: string; createProfile?: boolean }) => void;
  closeChat: () => void;
  draft: string;
  clearDraft: () => void;
  outbox: string;
  clearOutbox: () => void;
  profilesError: boolean;
  profilesLoading: boolean;
  /** O formulário de novo perfil está aberto no chat (ou não há nenhum perfil ainda). */
  creatingProfile: boolean;
  startCreatingProfile: () => void;
  cancelCreatingProfile: () => void;
  /** Chamado depois que o servidor criou o perfil: atualiza a lista e passa a usá-lo. */
  profileCreated: (p: Profile) => Promise<void>;
}

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [creatingProfile, setCreatingProfile] = useState(false);
  const profilesQ = useQuery({ queryKey: ["profiles"], queryFn: api.profiles, select: (d) => d.profiles });
  const profiles = profilesQ.data ?? [];
  const [profileId, setProfileIdState] = useState<string | null>(() => localStorage.getItem("cuidasus:profile"));
  const [chatOpen, setChatOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [outbox, setOutbox] = useState("");

  const profile = profiles.find((p) => p.id === profileId) ?? profiles[0] ?? null;

  const setProfileId = useCallback((id: string) => {
    localStorage.setItem("cuidasus:profile", id);
    setProfileIdState(id);
  }, []);

  const openChat = useCallback((opts?: { draft?: string; send?: string; profileId?: string; createProfile?: boolean }) => {
    if (opts?.createProfile) setCreatingProfile(true);
    if (opts?.profileId) setProfileId(opts.profileId);
    if (opts?.draft) setDraft(opts.draft);
    if (opts?.send) setOutbox(opts.send);
    setChatOpen(true);
  }, [setProfileId]);

  const value: Session = {
    profiles, profile, setProfileId, chatOpen, openChat, closeChat: () => setChatOpen(false),
    profilesLoading: profilesQ.isLoading, creatingProfile,
    startCreatingProfile: () => setCreatingProfile(true), cancelCreatingProfile: () => setCreatingProfile(false),
    profileCreated: async (p) => {
      await qc.invalidateQueries({ queryKey: ["profiles"] });
      setProfileId(p.id);
      setCreatingProfile(false);
    },
    draft, clearDraft: () => setDraft(""), outbox, clearOutbox: () => setOutbox(""), profilesError: profilesQ.isError,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession fora do SessionProvider");
  return v;
}
