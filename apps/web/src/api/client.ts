import type {
  CasesResponse, CaseStatus, ChatMessage, CheckinType, FacilitySearch, FacilityStatusValue,
  NeedFilter, Priority, Profile, Right, Wallet,
} from "./types";

export const CONTACT_ID = "demo";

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
  image?: File | null;
  audio?: Blob | null;
}

export const api = {
  profiles: () => request<{ profiles: Profile[] }>(`/api/profiles?contactId=${CONTACT_ID}`),

  messages: (profileId: string) =>
    request<{ messages: ChatMessage[] }>(`/api/chat/messages?profileId=${encodeURIComponent(profileId)}`),

  sendMessage: (input: SendMessageInput) => {
    const form = new FormData();
    form.set("profileId", input.profileId);
    form.set("clientMessageId", input.clientMessageId);
    form.set("text", input.text);
    if (input.image) form.set("image", input.image);
    if (input.audio) form.set("audio", input.audio, "audio.webm");
    return request<{ messages: ChatMessage[] }>("/api/chat/messages", { method: "POST", body: form });
  },

  checkin: (profileId: string, type: CheckinType) =>
    request<{ message: ChatMessage }>("/api/chat/checkin", json("POST", { profileId, type })),

  facilities: (p: { busca?: string; tipo?: NeedFilter }) => {
    const q = new URLSearchParams();
    if (p.busca) q.set(/^\d/.test(p.busca) ? "cep" : "bairro", p.busca);
    if (p.tipo) q.set("tipo", p.tipo);
    return request<FacilitySearch>(`/api/facilities?${q}`);
  },

  rights: () => request<{ rights: Right[] }>("/api/rights"),

  wallet: (profileId: string) => request<Wallet>(`/api/wallet/${encodeURIComponent(profileId)}`),

  cases: (f: { priority?: Priority | ""; status?: CaseStatus | "" }) => {
    const q = new URLSearchParams();
    if (f.priority) q.set("priority", f.priority);
    if (f.status) q.set("status", f.status);
    return request<CasesResponse>(`/api/team/cases?${q}`);
  },

  updateCase: (id: string, status: CaseStatus) =>
    request<unknown>(`/api/team/cases/${id}`, json("PATCH", { status })),

  replyCase: (id: string, text: string) =>
    request<unknown>(`/api/team/cases/${id}/reply`, json("POST", { text })),

  updateFacility: (id: string, status: FacilityStatusValue, note: string) =>
    request<unknown>(`/api/team/facilities/${id}/status`, json("PATCH", { status, note })),

  campaign: (c: { theme: string; message: string; targetNeighborhood: string }) =>
    request<{ delivered: number }>("/api/team/campaigns", json("POST", c)),

};
