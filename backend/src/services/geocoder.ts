import type { PrismaClient } from "@prisma/client";
import { centroid, type Point } from "../lib/geo.js";
import { normalize } from "../domain/normalize.js";

export interface CepLocation extends Point {
  /** Bairro do CEP, quando houver. */
  neighborhood: string | null;
}

/** Contrato usado pelo FacilityService. Nos testes, um dublê. */
export interface Geocoder {
  /** Devolve null quando o CEP não existe ou não pôde ser localizado agora. */
  locateCep(cep: string): Promise<CepLocation | null>;
}

type FetchFn = typeof fetch;
type Log = (event: string, data?: Record<string, unknown>) => void;
const TIMEOUT_MS = 5000;
// A política do Nominatim exige identificar o aplicativo.
const USER_AGENT = "MeuGuiaSUS/0.1 (projeto educativo; contato via repositorio no GitHub)";

/** Endereço de um CEP, venha do ViaCEP ou da BrasilAPI. */
interface Address {
  street: string;
  neighborhood: string;
  city: string;
  uf: string;
  /** Código IBGE do município com 6 dígitos (o mesmo das unidades do CNES). */
  ibgeCode: string | null;
}

async function getJson<T>(fetchFn: FetchFn, url: string, log: Log | undefined, service: string): Promise<T | null> {
  try {
    const res = await fetchFn(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) {
      // 404 do ViaCEP/BrasilAPI é "CEP não existe", não falha do serviço.
      if (res.status !== 404) log?.("geocoder_falhou", { service, status: res.status });
      return null;
    }
    return (await res.json()) as T;
  } catch (e) {
    log?.("geocoder_falhou", { service, reason: e instanceof Error ? e.name : "erro" });
    return null;
  }
}

const ibge6 = (v: unknown) => {
  const d = String(v ?? "").replace(/\D/g, "");
  return d.length >= 6 ? d.slice(0, 6) : null;
};

/** "Jardim Atlântico Leste (Itaipuaçu)" também vale como "Itaipuaçu". */
const neighborhoodNames = (bairro: string) => {
  const inside = /\(([^)]+)\)/.exec(bairro)?.[1];
  return [bairro.replace(/\s*\([^)]*\)\s*/g, " "), inside].filter((s): s is string => !!s?.trim()).map(normalize);
};

/**
 * CEP → coordenadas. O endereço vem do ViaCEP (ou da BrasilAPI, se o ViaCEP falhar). As coordenadas vêm do
 * OpenStreetMap e, se ele falhar ou bloquear o servidor, das próprias unidades do CNES no banco: o centro das
 * unidades do mesmo bairro, do mesmo CEP ou do mesmo município. O resultado fica em cache.
 */
export function createGeocoder(prisma: PrismaClient, fetchFn: FetchFn = fetch, log?: Log): Geocoder {
  async function findAddress(cep: string): Promise<Address | null> {
    const via = await getJson<{ erro?: unknown; logradouro?: string; bairro?: string; localidade?: string; uf?: string; ibge?: string }>(
      fetchFn, `https://viacep.com.br/ws/${cep}/json/`, log, "viacep");
    if (via && !via.erro) {
      return { street: via.logradouro ?? "", neighborhood: via.bairro ?? "", city: via.localidade ?? "", uf: via.uf ?? "", ibgeCode: ibge6(via.ibge) };
    }
    if (via?.erro) return null; // o ViaCEP respondeu que o CEP não existe
    const br = await getJson<{ street?: string; neighborhood?: string; city?: string; state?: string; ibge?: { city?: string } }>(
      fetchFn, `https://brasilapi.com.br/api/cep/v2/${cep}`, log, "brasilapi");
    if (!br?.city) return null;
    return { street: br.street ?? "", neighborhood: br.neighborhood ?? "", city: br.city, uf: br.state ?? "", ibgeCode: ibge6(br.ibge?.city) };
  }

  async function fromOpenStreetMap(a: Address): Promise<Point | null> {
    const queries = [
      a.street ? [a.street, a.neighborhood, a.city, a.uf, "Brasil"] : null,
      a.neighborhood ? [a.neighborhood, a.city, a.uf, "Brasil"] : null,
    ].filter((q): q is string[] => !!q).map((q) => q.filter(Boolean).join(", "));
    for (const q of queries) {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&q=${encodeURIComponent(q)}`;
      const first = (await getJson<Array<{ lat: string; lon: string }>>(fetchFn, url, log, "nominatim"))?.[0];
      if (!first) continue;
      const p = { lat: Number(first.lat), lng: Number(first.lon) };
      if (Number.isFinite(p.lat) && Number.isFinite(p.lng)) return p;
    }
    return null;
  }

  /** Reserva sem serviço externo: o centro das unidades do CNES mais parecidas com o endereço do CEP. */
  async function fromFacilities(cep: string, a: Address): Promise<Point | null> {
    const sameCep = await prisma.facility.findMany({ where: { cep }, select: { lat: true, lng: true } });
    if (sameCep.length) return centroid(sameCep);
    if (!a.ibgeCode) return null;
    const inCity = await prisma.facility.findMany({ where: { ibgeCode: a.ibgeCode }, select: { lat: true, lng: true, neighborhood: true, cep: true } });
    if (!inCity.length) return null;
    const names = neighborhoodNames(a.neighborhood);
    const sameNeighborhood = inCity.filter((f) => names.includes(normalize(f.neighborhood)));
    if (sameNeighborhood.length) return centroid(sameNeighborhood);
    const sameArea = inCity.filter((f) => f.cep?.startsWith(cep.slice(0, 5)));
    if (sameArea.length) return centroid(sameArea);
    return centroid(inCity);
  }

  return {
    async locateCep(cep) {
      const key = `cep:${cep}`;
      const cached = await prisma.geocodeCache.findUnique({ where: { query: key } });
      if (cached) return { lat: cached.lat, lng: cached.lng, neighborhood: cached.label };

      const address = await findAddress(cep);
      if (!address) return null;
      const point = (await fromOpenStreetMap(address)) ?? (await fromFacilities(cep, address));
      if (!point) return null;

      const data = { ...point, label: address.neighborhood || null };
      await prisma.geocodeCache.upsert({ where: { query: key }, create: { query: key, ...data }, update: data });
      return { ...point, neighborhood: data.label };
    },
  };
}
