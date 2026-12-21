/**
 * Importa para o banco as unidades públicas de saúde do Brasil inteiro (arquivo nacional do CNES).
 *   make cnes-importar                                   baixa o arquivo do dia e atualiza o banco
 *   npm run cnes:importar -w backend -- --arquivo x.zip  usa um zip já baixado
 *   ... -- --forcar                                      grava mesmo se vierem bem menos unidades do que há no banco
 * Fonte: https://dadosabertos.saude.gov.br/dataset/cnes-cadastro-nacional-de-estabelecimentos-de-saude
 */
import path from "node:path";
import "../src/lib/config.js"; // carrega config/.env antes do Prisma
import { closeDb, prisma } from "../src/adapters/db.js";
import { importCnes } from "../src/services/cnesImport.js";

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

const started = Date.now();
try {
  const zip = arg("--arquivo");
  const r = await importCnes(prisma, {
    zipFile: zip ? path.resolve(process.env.INIT_CWD ?? process.cwd(), zip) : undefined,
    force: process.argv.includes("--forcar"),
    log: (m) => console.log(m),
  });
  console.log(`Pronto em ${Math.round((Date.now() - started) / 1000)} s: ${r.total} unidades (${r.created} novas, ${r.updated} atualizadas, ${r.removed} removidas).`);
} catch (err) {
  console.error(`[erro] ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
} finally {
  await closeDb();
}
