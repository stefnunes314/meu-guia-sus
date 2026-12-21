import type { PrismaClient } from "@prisma/client";
import type { Point } from "../lib/geo.js";

export interface CepLocation extends Point {
  /** Bairro devolvido pelo ViaCEP, quando houver. */
  neighborhood: string | null;
}

/** Contrato usado pelo FacilityService. Nos testes, um dublê. */
export interface Geocoder {
  /** Devolve null quando o CEP não existe ou não pôde ser localizado agora. */
  locateCep(cep: string): Promise<CepLocation | null>;
}

type FetchFn = typeof fetch;
const TIMEOUT_MS = 5000;
// A política do Nominatim exige identificar o aplicativo.
const USER_AGENT = "MeuGuiaSUS/0.1 (projeto educativo; contato via repositorio no GitHub)";

interface ViaCep {
  erro?: boolean | string;
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
}

async function getJson<T>(fetchFn: FetchFn, url: string): Promise<T | null> {
  try {
    const res = await fetchFn(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** ViaCEP (endereço) + Nominatim/OpenStreetMap (coordenadas), com cache no banco. */
export function createGeocoder(prisma: PrismaClient, fetchFn: FetchFn = fetch): Geocoder {
  async function geocode(query: string): Promise<Point | null> {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&q=${encodeURIComponent(query)}`;
    const found = await getJson<Array<{ lat: string; lon: string }>>(fetchFn, url);
    const first = found?.[0];
    if (!first) return null;
    const lat = Number(first.lat);
    const lng = Number(first.lon);
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  }

  return {
    async locateCep(cep) {
      const key = `cep:${cep}`;
      const cached = await prisma.geocodeCache.findUnique({ where: { query: key } });
      if (cached) return { lat: cached.lat, lng: cached.lng, neighborhood: cached.label };

      const via = await getJson<ViaCep>(fetchFn, `https://viacep.com.br/ws/${cep}/json/`);
      if (!via || via.erro) return null;

      const city = via.localidade ?? "";
      const uf = via.uf ?? "";
      const attempts = [
        [via.logradouro, via.bairro, city, uf, "Brasil"],
        [via.bairro, city, uf, "Brasil"],
      ]
        .map((parts) => parts.filter(Boolean).join(", "))
        .filter((_, i) => (i === 0 ? !!via.logradouro : !!via.bairro));

      for (const q of attempts) {
        const point = await geocode(q);
        if (point) {
          const data = { ...point, label: via.bairro || null };
          await prisma.geocodeCache.upsert({ where: { query: key }, create: { query: key, ...data }, update: data });
          return { ...point, neighborhood: data.label };
        }
      }
      return null;
    },
  };
}
