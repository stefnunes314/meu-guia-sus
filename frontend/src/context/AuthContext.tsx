import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../api/client";
import type { AuthUser } from "../api/types";

export type AuthStatus = "loading" | "anon" | "auth";

interface Auth {
  status: AuthStatus;
  user: AuthUser | null;
  /** false quando falta VITE_GOOGLE_CLIENT_ID: o botão do Google não pode ser exibido. */
  googleConfigured: boolean;
  loginOpen: boolean;
  /** Frase opcional exibida no modal ("Entre para ver sua Carteira Viva"). */
  loginReason: string | null;
  openLogin: (reason?: string) => void;
  closeLogin: () => void;
  /** Envia o ID token do Google ao back-end. Lança Error com mensagem amigável se falhar. */
  loginWithCredential: (credential: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Reconfere a sessão no servidor (por exemplo, depois de um 401). */
  refresh: () => Promise<void>;
}

const Ctx = createContext<Auth | null>(null);

export function AuthProvider({ children, googleConfigured = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID) }: { children: ReactNode; googleConfigured?: boolean }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginReason, setLoginReason] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await api.me();
      setUser(res.user);
      setStatus("auth");
    } catch {
      // 401 (sem sessão) ou servidor fora do ar: em ambos os casos, não há usuário logado.
      setUser(null);
      setStatus("anon");
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const loginWithCredential = useCallback(async (credential: string) => {
    const res = await api.googleLogin(credential);
    setUser(res.user);
    setStatus("auth");
    setLoginOpen(false);
    setLoginReason(null);
    // Os perfis do navegador passaram a ser da conta (ou a conta trouxe os dela): recarrega tudo que depende deles.
    await qc.invalidateQueries();
  }, [qc]);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch (e) {
      // Se o servidor não respondeu, ainda assim limpamos o estado local. O cookie expira sozinho.
      if (!(e instanceof ApiError)) throw e;
    }
    setUser(null);
    setStatus("anon");
    // Os perfis da conta deixam de valer neste navegador: limpa o que estava na tela e recarrega.
    qc.removeQueries({ queryKey: ["wallet"] });
    qc.removeQueries({ queryKey: ["messages"] });
    await qc.invalidateQueries({ queryKey: ["profiles"] });
  }, [qc]);

  const value = useMemo<Auth>(
    () => ({
      status, user, googleConfigured, loginOpen, loginReason,
      openLogin: (reason) => { setLoginReason(reason ?? null); setLoginOpen(true); },
      closeLogin: () => setLoginOpen(false),
      loginWithCredential, logout, refresh,
    }),
    [status, user, googleConfigured, loginOpen, loginReason, loginWithCredential, logout, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth fora do AuthProvider");
  return v;
}
