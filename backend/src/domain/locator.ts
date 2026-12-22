import { normalize } from "./normalize.js";
import type { ServiceNeed } from "./serviceNeed.js";

/** Unidade real do CNES, já ordenada por distância. */
export interface NearbyUnit {
  name: string;
  type: string;
  address: string;
  neighborhood: string;
  distanceKm: number;
}

const MAP_HINT = 'Veja outras opções na aba "Onde Ir & SUS" aqui no site.';
const NO_UNITS = 'Veja as unidades perto de você na aba "Onde Ir & SUS" aqui no site.';

const LABEL: Record<ServiceNeed, string> = {
  UBS: "UBS mais próxima",
  UPA: "UPA ou hospital mais próximo",
  CAPS: "CAPS mais próximo",
  VACINAS_REMEDIOS: "Unidade mais próxima",
};

const km = (n: number) => (n < 0.2 ? "no seu bairro" : `a cerca de ${n.toFixed(1).replace(".", ",")} km`);

/** Frase fixa com a unidade mais próxima. Vem dos dados reais, nunca do modelo. */
export function describeNearest(units: NearbyUnit[], need: ServiceNeed): string {
  const u = units[0];
  if (!u) return NO_UNITS;
  const where = [u.address, u.neighborhood].filter(Boolean).join(", ");
  return `${LABEL[need]}: ${u.name} (${where}), ${km(u.distanceKm)}. ${MAP_HINT}`;
}

/** Acrescenta a unidade à resposta, a menos que ela já tenha sido citada pelo nome. */
export function withNearest(reply: string, units: NearbyUnit[], need: ServiceNeed | null): string {
  if (!need) return reply;
  const cited = units.some((u) => normalize(reply).includes(normalize(u.name)));
  if (cited) {
    // A unidade já foi citada. Só falta apontar o mapa, se a resposta ainda não fez isso.
    return normalize(reply).includes("onde ir") ? reply : `${reply}\n\n${MAP_HINT}`;
  }
  return `${reply}\n\n${describeNearest(units, need)}`;
}
