export type Priority = "VERMELHO" | "AMARELO" | "VERDE";
export type Author = "CIDADAO" | "AGENTE";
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
  priority?: Priority | null;
  /** Tipo de unidade que o agente indicou. Vira o botão "Ver no mapa". */
  serviceType?: NeedFilter | null;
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
}

export interface TimelineEntry {
  id: string;
  kind: "CONVERSA" | "ALERTA";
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

export interface AuthUser {
  name: string;
  email: string;
  picture: string | null;
}

export const AGE_GROUPS = ["Criança (0 a 11)", "Adolescente (12 a 17)", "Adulto (18 a 59)", "Idoso (60 ou mais)"] as const;
export const BONDS = ["Mãe", "Pai", "Filho(a)", "Irmão(ã)", "Avó/Avô", "Cônjuge", "Outro"] as const;

export interface NewProfileInput {
  name: string;
  relation: "TITULAR" | "DEPENDENTE";
  bond?: string;
  ageGroup: (typeof AGE_GROUPS)[number];
  neighborhood: string;
  cep?: string;
}
