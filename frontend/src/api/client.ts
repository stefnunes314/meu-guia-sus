import type {
  AuthUser, ChatMessage, FacilitySearch,
  NeedFilter, NewProfileInput, Profile, Right, Wallet,
} from "./types";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const GENERIC = "Não consegui falar com o servidor agora. Tente de novo em instantes.";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new ApiError(GENERIC, 0);
  }
  if (!res.ok) {
    let msg = GENERIC;
    try {
      const body = await res.json();
      if (res.status < 500 && typeof body?.error === "string") msg = body.error;
    } catch { /* corpo vazio */ }
    throw new ApiError(msg, res.status);
  }
  return res.json() as Promise<T>;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export interface SendMessageInput {
  profileId: string;
  clientMessageId: string;
  text: string;
}

export const api = {
  me: () => request<{ ok: true; user: AuthUser }>("/api/auth/me"),

  googleLogin: (credential: string) => request<{ ok: true; user: AuthUser }>("/api/auth/google", json("POST", { credential })),

  logout: () => request<{ ok: true }>("/api/auth/logout", { method: "POST" }),

  profiles: () => request<{ profiles: Profile[] }>("/api/profiles"),

  createProfile: (input: NewProfileInput) => request<{ profile: Profile }>("/api/profiles", json("POST", input)),

  messages: (profileId: string) =>
    request<{ messages: ChatMessage[] }>(`/api/chat/messages?profileId=${encodeURIComponent(profileId)}`),

  sendMessage: (input: SendMessageInput) => request<{ messages: ChatMessage[] }>("/api/chat/messages", json("POST", input)),


  facilities: (p: { busca?: string; tipo?: NeedFilter }) => {
    const q = new URLSearchParams();
    if (p.busca) q.set(/^\d/.test(p.busca) ? "cep" : "bairro", p.busca);
    if (p.tipo) q.set("tipo", p.tipo);
    return request<FacilitySearch>(`/api/facilities?${q}`);
  },

  rights: () => request<{ rights: Right[] }>("/api/rights"),

  wallet: (profileId: string) => request<Wallet>(`/api/wallet/${encodeURIComponent(profileId)}`),

};
