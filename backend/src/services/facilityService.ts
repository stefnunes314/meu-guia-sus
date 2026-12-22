import type { Facility, PrismaClient } from "@prisma/client";
import { config } from "../lib/config.js";
import { centroid, haversineKm, round1, type Point } from "../lib/geo.js";
import { HttpError } from "../lib/httpError.js";
import { normalize } from "../domain/normalize.js";
import type { NearbyUnit } from "../domain/locator.js";
import type { Geocoder } from "./geocoder.js";

export type NeedFilter = "UBS" | "UPA" | "CAPS" | "VACINAS_REMEDIOS";

/** Tipos de unidade que atendem cada necessidade. */
const TYPES_BY_NEED: Record<NeedFilter, string[]> = {
  UBS: ["UBS"],
  UPA: ["UPA", "HOSPITAL"],
  CAPS: ["CAPS"],
  VACINAS_REMEDIOS: ["UBS", "FARMACIA"],
};

export interface FacilityDto {
  id: string;
  cnesCode: number;
  name: string;
  type: string;
  address: string;
  neighborhood: string;
  cep: string | null;
  lat: number;
  lng: number;
  distanceKm: number;
}

export interface FacilitySearchDto {
  center: Point;
  facilities: FacilityDto[];
  notice: string | null;
}

export interface SearchParams {
  cep?: string;
  bairro?: string;
  tipo?: NeedFilter;
}

const MAX_RESULTS = 40;
/** Acima disso, a unidade mais próxima de um CEP localizado já é "longe" e o usuário é avisado. */
const FAR_KM = 15;
/** Unidades além disso do ponto buscado não entram na lista: não adianta indicar unidade de outra região. */
const RADIUS_KM = 50;
const NOT_EXACT = "Não achei unidade exatamente nesse CEP ou bairro. Mostrando as mais próximas da região. Tente outro CEP ou o nome de um bairro vizinho.";

const regionCenter = (): Point => ({ lat: config.region.centerLat, lng: config.region.centerLng });

export const toFacilityDto = (f: Facility, from: Point): FacilityDto => ({
  id: f.id,
  cnesCode: f.cnesCode,
  name: f.name,
  type: f.type,
  address: f.address,
  neighborhood: f.neighborhood,
  cep: f.cep,
  lat: f.lat,
  lng: f.lng,
  distanceKm: round1(haversineKm(from, f)),
});

export interface SearchDeps {
  prisma: PrismaClient;
  geocoder: Geocoder;
}
/** Unidades públicas a até `radiusKm` do ponto, mais próximas primeiro. Filtra no banco por uma caixa em volta do ponto. */
async function nearby(prisma: PrismaClient, center: Point, types: readonly string[] | null, radiusKm = RADIUS_KM): Promise<FacilityDto[]> {
  const dLat = radiusKm / 111;
  const dLng = radiusKm / (111 * Math.max(Math.cos((center.lat * Math.PI) / 180), 0.01));
  const rows = await prisma.facility.findMany({
    where: {
      isPublic: true,
      lat: { gte: center.lat - dLat, lte: center.lat + dLat },
      lng: { gte: center.lng - dLng, lte: center.lng + dLng },
      ...(types ? { type: { in: [...types] } } : {}),
    },
  });
  return rows
    .map((f) => toFacilityDto(f, center))
    .filter((f) => f.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, MAX_RESULTS);
}
export async function searchFacilities(deps: SearchDeps, params: SearchParams): Promise<FacilitySearchDto> {
  const types = params.tipo ? TYPES_BY_NEED[params.tipo] : null;
  const cep = params.cep?.replace(/\D/g, "");
  const bairro = params.bairro?.trim();

  if (cep) {
    if (cep.length !== 8) throw new HttpError(400, "Confira o CEP: ele tem 8 números.");
    const loc = await deps.geocoder.locateCep(cep);
    // CEP que o ViaCEP/OpenStreetMap não localizam: lista vazia (o front mostra "nenhuma unidade encontrada").
    if (!loc) return { center: regionCenter(), facilities: [], notice: null };
    // O ponto do CEP é o centro: a lista traz as unidades do entorno dele, de qualquer município.
    const center = { lat: loc.lat, lng: loc.lng };
    const facilities = await nearby(deps.prisma, center, types);
    let notice: string | null = null;
    if (facilities.length === 0) notice = `Não encontrei unidade pública a até ${RADIUS_KM} km desse CEP.`;
    else if (facilities[0].distanceKm > FAR_KM) notice = `A unidade mais próxima desse CEP fica a ${facilities[0].distanceKm} km. Mostrando as mais próximas dele.`;
    return { center, facilities, notice };
  }

  let center = regionCenter();
  let notice: string | null = null;
  if (bairro) {
    // Bairro sem CEP: procura no município da demonstração (o mesmo nome de bairro existe em muitas cidades).
    const nb = normalize(bairro);
    const inCity = nb.length >= 2 ? await deps.prisma.facility.findMany({ where: { isPublic: true, ibgeCode: config.region.ibgeCode } }) : [];
    const matches = inCity.filter((f) => normalize(f.neighborhood).includes(nb));
    // No bairro da demonstração o ponto de referência é o Polo Sanitário configurado; nos demais, o centro das unidades do bairro.
    if (nb !== normalize(config.region.neighborhood) && matches.length) center = centroid(matches);
    if (!matches.length) notice = NOT_EXACT;
  }
  return { center, facilities: await nearby(deps.prisma, center, types), notice };
}
/**
 * Unidades públicas mais próximas da pessoa, para a conversa. Usa o CEP do perfil (o mesmo ponto que o Onde Ir usaria);
 * perfis antigos, sem CEP, caem no bairro dentro do município de referência.
 */
export async function nearestUnits(
  deps: { prisma: PrismaClient; geocoder?: Geocoder },
  profile: { neighborhood: string; cep: string | null },
  need: NeedFilter,
  limit = 3,
): Promise<NearbyUnit[]> {
  const cep = profile.cep?.replace(/\D/g, "");
  const loc = cep?.length === 8 && deps.geocoder ? await deps.geocoder.locateCep(cep) : null;
  const facilities = loc
    ? await nearby(deps.prisma, { lat: loc.lat, lng: loc.lng }, TYPES_BY_NEED[need])
    : (await searchFacilities({ prisma: deps.prisma, geocoder: { locateCep: async () => null } }, { bairro: profile.neighborhood, tipo: need })).facilities;
  return facilities.slice(0, limit).map((f) => ({
    name: f.name,
    type: f.type,
    address: f.address,
    neighborhood: f.neighborhood,
    distanceKm: f.distanceKm,
  }));
}
