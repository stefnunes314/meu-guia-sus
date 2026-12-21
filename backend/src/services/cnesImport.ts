/**
 * Importa para o banco as unidades públicas de saúde do Brasil inteiro, a partir do arquivo nacional do CNES
 * que o Ministério da Saúde publica (atualizado diariamente). Roda sob comando: `make cnes-importar`.
 * A busca do app usa só o banco; nenhuma pesquisa depende da API do CNES.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { PrismaClient } from "@prisma/client";
import yauzl from "yauzl";
import { dropMisplaced, mapCnesRow, parseCsvLine, type FacilityInput } from "../domain/cnes.js";

type FetchFn = typeof fetch;

/** Arquivo nacional do CNES (Portal de Dados Abertos do SUS). */
export const CNES_CSV_URL = "https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/CNES/cnes_estabelecimentos_csv.zip";
/** Nomes dos municípios (o arquivo do CNES só traz o código IBGE). */
export const IBGE_MUNICIPIOS_URL = "https://servicodados.ibge.gov.br/api/v1/localidades/municipios?view=nivelado";
/** O S3 do Ministério recusa (403) pedidos sem User-Agent de navegador. */
const USER_AGENT = "Mozilla/5.0 (compatible; MeuGuiaSUS/0.1)";
/** Linhas gravadas por comando no banco. */
const BATCH = 5000;
/** Se o arquivo novo vier com menos da metade das unidades atuais, algo deu errado no download: não apaga nada. */
const MIN_RATIO = 0.5;

/** Baixa um arquivo para o disco (o zip tem ~60 MB; não cabe ficar só na memória com folga). */
export async function downloadToFile(url: string, file: string, fetchFn: FetchFn = fetch): Promise<number> {
  const res = await fetchFn(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10 * 60_000) });
  if (!res.ok || !res.body) throw new Error(`Download falhou (${res.status}) em ${url}`);
  await pipeline(Readable.fromWeb(res.body as import("node:stream/web").ReadableStream), fs.createWriteStream(file));
  return fs.statSync(file).size;
}

/** Primeiro .csv dentro do zip. */
function findCsvEntry(zip: yauzl.ZipFile): Promise<yauzl.Entry> {
  return new Promise((resolve, reject) => {
    const done = (fn: () => void) => {
      zip.removeAllListeners("entry").removeAllListeners("end").removeAllListeners("error");
      fn();
    };
    zip.on("entry", (e: yauzl.Entry) => (e.fileName.toLowerCase().endsWith(".csv") ? done(() => resolve(e)) : zip.readEntry()));
    zip.on("end", () => done(() => reject(new Error("O zip do CNES não tem arquivo .csv."))));
    zip.on("error", (err: Error) => done(() => reject(err)));
    zip.readEntry();
  });
}

/** Linhas do .csv de dentro do zip. O arquivo do CNES vem em Latin-1. */
export async function* zipCsvLines(file: string): AsyncGenerator<string> {
  const zip = await yauzl.openPromise(file, { lazyEntries: true });
  try {
    const stream = await zip.openReadStreamPromise(await findCsvEntry(zip));
    stream.setEncoding("latin1");
    yield* readline.createInterface({ input: stream, crlfDelay: Infinity });
  } finally {
    zip.close();
  }
}

/** Código IBGE de 6 dígitos (o do CNES) -> nome do município. */
export async function loadCityNames(fetchFn: FetchFn = fetch): Promise<Map<string, string>> {
  const res = await fetchFn(IBGE_MUNICIPIOS_URL, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`IBGE respondeu ${res.status}`);
  const list = (await res.json()) as Array<{ "municipio-id": number; "municipio-nome": string }>;
  return new Map(list.map((m) => [String(m["municipio-id"]).slice(0, 6), m["municipio-nome"]]));
}

/** Lê as linhas do CSV e devolve só as unidades que o app usa. */
export async function parseCnes(lines: AsyncIterable<string>, cities: Map<string, string>) {
  let header: string[] | null = null;
  let rows = 0;
  const units: FacilityInput[] = [];
  for await (const line of lines) {
    if (!line.trim()) continue;
    const cells = parseCsvLine(line);
    if (!header) {
      header = cells.map((c) => c.trim());
      if (!header.includes("CO_CNES") || !header.includes("TP_UNIDADE")) throw new Error("O arquivo não tem o formato esperado do CNES.");
      continue;
    }
    rows++;
    const row = Object.fromEntries(header.map((k, i) => [k, cells[i]]));
    const u = mapCnesRow(row, (code) => cities.get(code) ?? "");
    if (u) units.push(u);
  }
  // Um mesmo código CNES não deve aparecer duas vezes; se aparecer, vale a última linha.
  const unique = [...new Map(units.map((u) => [u.cnesCode, u])).values()];
  const placed = dropMisplaced(unique);
  return { rows, units: placed, misplaced: unique.length - placed.length };
}

/**
 * Grava as unidades: cria as novas, atualiza as existentes pelo código CNES (os ids não mudam)
 * e apaga as que saíram do CNES. Tudo em uma transação: ou entra o arquivo novo inteiro, ou nada muda.
 */
export async function saveCnes(prisma: PrismaClient, units: FacilityInput[], opts: { force?: boolean } = {}) {
  const current = await prisma.facility.count();
  if (!opts.force && units.length < current * MIN_RATIO) {
    throw new Error(`O arquivo trouxe ${units.length} unidades e o banco tem ${current}. Parece incompleto; nada foi alterado.`);
  }
  return prisma.$transaction(
    async (tx) => {
      let created = 0;
      for (let i = 0; i < units.length; i += BATCH) {
        const b = units.slice(i, i + BATCH);
        const r = await tx.$queryRaw<Array<{ created: number }>>`
          WITH up AS (
            INSERT INTO facilities (cnes_code, name, type, address, neighborhood, cep, city, ibge_code, lat, lng, is_public)
            SELECT * FROM unnest(
              ${b.map((u) => u.cnesCode)}::int[], ${b.map((u) => u.name)}::text[], ${b.map((u) => u.type)}::text[],
              ${b.map((u) => u.address)}::text[], ${b.map((u) => u.neighborhood)}::text[], ${b.map((u) => u.cep)}::text[],
              ${b.map((u) => u.city)}::text[], ${b.map((u) => u.ibgeCode)}::text[], ${b.map((u) => u.lat)}::float8[],
              ${b.map((u) => u.lng)}::float8[], ${b.map((u) => u.isPublic)}::boolean[]
            )
            ON CONFLICT (cnes_code) DO UPDATE SET
              name = EXCLUDED.name, type = EXCLUDED.type, address = EXCLUDED.address, neighborhood = EXCLUDED.neighborhood,
              cep = EXCLUDED.cep, city = EXCLUDED.city, ibge_code = EXCLUDED.ibge_code, lat = EXCLUDED.lat, lng = EXCLUDED.lng,
              is_public = EXCLUDED.is_public
            RETURNING (xmax = 0) AS inserted
          )
          SELECT count(*) FILTER (WHERE inserted)::int AS created FROM up`;
        created += r[0].created;
      }
      const removed = await tx.$executeRaw`DELETE FROM facilities WHERE NOT (cnes_code = ANY(${units.map((u) => u.cnesCode)}::int[]))`;
      return { total: units.length, created, updated: units.length - created, removed };
    },
    { maxWait: 30_000, timeout: 10 * 60_000 },
  );
}

/** Fluxo completo do comando: baixa (ou usa um zip local), filtra e grava. */
export async function importCnes(
  prisma: PrismaClient,
  opts: { zipFile?: string; fetchFn?: FetchFn; force?: boolean; log?: (msg: string) => void } = {},
) {
  const log = opts.log ?? (() => undefined);
  const fetchFn = opts.fetchFn ?? fetch;
  const tmpDir = opts.zipFile ? null : fs.mkdtempSync(path.join(os.tmpdir(), "cnes-"));
  const zipFile = opts.zipFile ?? path.join(tmpDir!, "cnes.zip");
  try {
    if (!opts.zipFile) {
      log("Baixando o arquivo nacional do CNES...");
      const size = await downloadToFile(CNES_CSV_URL, zipFile, fetchFn);
      log(`  ${(size / 1024 / 1024).toFixed(1)} MB`);
    }
    log("Buscando os nomes dos municípios no IBGE...");
    const cities = await loadCityNames(fetchFn);
    log("Lendo o arquivo...");
    const parsed = await parseCnes(zipCsvLines(zipFile), cities);
    log(`  ${parsed.rows} estabelecimentos no CNES, ${parsed.units.length} unidades públicas ativas aproveitadas (${parsed.misplaced} com coordenada errada descartadas).`);
    log("Gravando no banco...");
    const saved = await saveCnes(prisma, parsed.units, { force: opts.force });
    return { rows: parsed.rows, misplaced: parsed.misplaced, ...saved };
  } finally {
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
