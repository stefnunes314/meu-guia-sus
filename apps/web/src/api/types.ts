export type Priority = "VERMELHO" | "AMARELO" | "VERDE";
export type CaseStatus = "ABERTO" | "EM_ACOMPANHAMENTO" | "RESOLVIDO";
export type FacilityStatusValue = "DISPONIVEL" | "ATENCAO" | "SEM_INFO";
export type Author = "CIDADAO" | "AGENTE" | "CHECKIN" | "EQUIPE" | "CAMPANHA";
export type FacilityType = "UBS" | "UPA" | "HOSPITAL" | "CAPS" | "FARMACIA";
/** Filtro de necessidade usado na busca de unidades. */
export type NeedFilter = "" | "UBS" | "UPA" | "CAPS" | "VACINAS_REMEDIOS";

export interface Profile {
  id: string;
  name: string;
  relation: "TITULAR" | "DEPENDENTE";
  ageGroup: string;
  neighborhood: string;
  cep?: string | null;
  /** Rótulo de vínculo, ex.: "Mãe". */
  bond?: string;
}

export interface ChatMessage {
  id: string;
  profileId: string;
  clientMessageId?: string | null;
  author: Author;
  text: string;
  mediaType?: "IMAGE" | "AUDIO" | null;
  mediaUrl?: string | null;
  priority?: Priority | null;
  createdAt: string;
}

export interface Facility {
  id: string;
  cnesCode: number;
  name: string;
  type: FacilityType;
  address: string;
  neighborhood: string;
  cep?: string | null;
  lat: number;
  lng: number;
  distanceKm?: number | null;
  status: FacilityStatusValue;
  note?: string | null;
  statusUpdatedAt?: string | null;
}

export interface FacilitySearch {
  center: { lat: number; lng: number };
  facilities: Facility[];
  /** Mensagem quando não há resultado exato para o CEP ou bairro. */
  notice?: string | null;
}

export interface Right {
  id: string;
  title: string;
  summary: string;
  forWhat: string;
  commonRequests: string[];
  askTopic: string;
  need: NeedFilter;
}

export interface WalletItem {
  id: string;
  label: string;
  lastReportedAt: string;
  fromImage?: boolean;
}

export interface TimelineEntry {
  id: string;
  kind: "CONVERSA" | "CHECKIN" | "EQUIPE" | "CAMPANHA" | "ALERTA";
  text: string;
  priority?: Priority | null;
  createdAt: string;
}

export interface Wallet {
  profile: Profile;
  activeAlerts: { id: string; priority: Priority; summary: string }[];
  conditions: WalletItem[];
  medications: WalletItem[];
  timeline: TimelineEntry[];
}

export interface CaseItem {
  id: string;
  profileId: string;
  profileName: string;
  relation: "TITULAR" | "DEPENDENTE";
  priority: Priority;
  status: CaseStatus;
  summary: string;
  neighborhood: string;
  lat?: number | null;
  lng?: number | null;
  createdAt: string;
}

export interface CasesResponse {
  cases: CaseItem[];
  counts: Record<Priority, number>;
}

export type CheckinType = "CRONICO" | "POS_TRATAMENTO";
