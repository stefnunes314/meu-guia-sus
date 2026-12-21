/**
 * Regras para transformar uma linha do arquivo nacional do CNES (cnes_estabelecimentos.csv, publicado pelo
 * Ministério da Saúde) em uma unidade do nosso modelo. Funções puras: o download e a gravação ficam em services/cnesImport.
 */
import { haversineKm, type Point } from "../lib/geo.js";

export type FacilityType = "UBS" | "UPA" | "HOSPITAL" | "CAPS" | "FARMACIA";

export interface FacilityInput {
  cnesCode: number;
  name: string;
  type: FacilityType;
  address: string;
  neighborhood: string;
  cep: string | null;
  city: string;
  /** Código IBGE do município com 6 dígitos (o do CNES). */
  ibgeCode: string;
  lat: number;
  lng: number;
  isPublic: boolean;
}

/** TP_UNIDADE do CNES -> tipo usado no app. Os demais tipos ficam de fora. */
export const TYPE_BY_CNES_CODE: Record<number, FacilityType> = {
  1: "UBS", // posto de saúde
  2: "UBS", // centro de saúde / UBS / USF
  73: "UPA", // pronto atendimento
  5: "HOSPITAL", // hospital geral
  70: "CAPS",
  43: "FARMACIA",
};

/** Caixa do território brasileiro. Coordenada fora dela é erro de cadastro. */
const BRASIL = { minLat: -34, maxLat: 5.5, minLng: -74.5, maxLng: -28.5 };
/** Unidade a mais disso do ponto central das unidades do seu município é cadastro com coordenada errada. */
export const MAX_KM_FROM_MUNICIPALITY = 60;

const ACRONYMS = new Set(["USF", "UBS", "UPA", "CAPS", "CAPSI", "SES", "RJ", "NAF", "CEAF", "CMS", "PA", "S/N", "II", "III", "IV", "SMS", "HU"]);
const LOWER = new Set(["do", "da", "de", "dos", "das", "e"]);

/** "POLO SANITARIO RIO DO OURO" -> "Polo Sanitario Rio do Ouro". */
export function prettyName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((w, i) => {
      if (ACRONYMS.has(w.toUpperCase())) return w.toUpperCase();
      if (i > 0 && LOWER.has(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

/** Divide uma linha do CSV do CNES (separador `;`, campos entre aspas, aspas internas dobradas). */
export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ";") {
      out.push(field);
      field = "";
    } else field += ch;
  }
  out.push(field);
  return out;
}

export type CnesRow = Record<string, string | undefined>;

/** Linha do arquivo -> unidade do app, ou null quando não serve (privada, desativada, tipo fora do app, sem coordenada). */
export function mapCnesRow(row: CnesRow, cityName: (ibgeCode: string) => string): FacilityInput | null {
  const v = (k: string) => (row[k] ?? "").trim();

  // Cadastro desabilitado (motivo preenchido) não atende mais.
  if (v("CO_MOTIVO_DESAB")) return null;

  const type = TYPE_BY_CNES_CODE[Number(v("TP_UNIDADE"))];
  if (!type) return null;

  // Natureza jurídica iniciada em 1 = administração pública. Clínicas privadas não entram na busca do SUS.
  if (!v("CO_NATUREZA_JUR").startsWith("1")) return null;

  const lat = Number(v("NU_LATITUDE"));
  const lng = Number(v("NU_LONGITUDE"));
  if (!v("NU_LATITUDE") || !v("NU_LONGITUDE") || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < BRASIL.minLat || lat > BRASIL.maxLat || lng < BRASIL.minLng || lng > BRASIL.maxLng) return null;

  const cnesCode = Number(v("CO_CNES"));
  const ibgeCode = v("CO_IBGE");
  const name = v("NO_FANTASIA") || v("NO_RAZAO_SOCIAL");
  if (!Number.isInteger(cnesCode) || cnesCode <= 0 || !/^\d{6}$/.test(ibgeCode) || !name) return null;

  const cep = v("CO_CEP").replace(/\D/g, "");
  return {
    cnesCode,
    name: prettyName(name),
    type,
    address: prettyName([v("NO_LOGRADOURO"), v("NU_ENDERECO")].filter(Boolean).join(", ")),
    neighborhood: prettyName(v("NO_BAIRRO")),
    cep: cep.length === 8 ? cep : null,
    city: cityName(ibgeCode),
    ibgeCode,
    lat,
    lng,
    isPublic: true,
  };
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/** Tira as unidades com coordenada longe demais das outras do mesmo município (erro de cadastro). */
export function dropMisplaced(units: FacilityInput[]): FacilityInput[] {
  const byCity = new Map<string, FacilityInput[]>();
  for (const u of units) {
    const list = byCity.get(u.ibgeCode);
    if (list) list.push(u);
    else byCity.set(u.ibgeCode, [u]);
  }
  const out: FacilityInput[] = [];
  for (const list of byCity.values()) {
    const center: Point = { lat: median(list.map((u) => u.lat)), lng: median(list.map((u) => u.lng)) };
    out.push(...list.filter((u) => haversineKm(center, u) <= MAX_KM_FROM_MUNICIPALITY));
  }
  return out;
}
