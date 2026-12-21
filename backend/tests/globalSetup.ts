import { execSync } from "node:child_process";
import path from "node:path";
import { Client } from "pg";

const URL_TESTE = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5433/meu_guia_test";

/**
 * Prepara um PostgreSQL limpo para os testes: cria o banco se faltar, apaga o esquema e aplica TODAS as migrações do zero
 * (então os testes também provam que as migrações funcionam). Precisa do Postgres local no ar: make db-up.
 */
export default async function setup() {
  const alvo = new URL(URL_TESTE);
  const nomeBanco = alvo.pathname.slice(1);
  if (!/^[a-z0-9_]+$/i.test(nomeBanco)) throw new Error(`Nome de banco de teste inválido: ${nomeBanco}`);

  // 1) Conecta no banco "postgres" do mesmo servidor para poder criar o banco de teste.
  const admin = new URL(URL_TESTE);
  admin.pathname = "/postgres";
  const adminClient = new Client({ connectionString: admin.toString() });
  try {
    await adminClient.connect();
  } catch (e) {
    throw new Error(
      `Não consegui conectar ao PostgreSQL de teste (${alvo.host}). Suba o banco local com: make db-up\n(${e instanceof Error ? e.message : e})`,
    );
  }
  const existe = await adminClient.query("SELECT 1 FROM pg_database WHERE datname = $1", [nomeBanco]);
  if (existe.rowCount === 0) await adminClient.query(`CREATE DATABASE "${nomeBanco}"`); // identificador validado acima
  await adminClient.end();

  // 2) Esquema limpo.
  const client = new Client({ connectionString: URL_TESTE });
  await client.connect();
  await client.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  await client.end();

  // 3) Todas as migrações, do zero.
  execSync("npx prisma migrate deploy", {
    cwd: path.resolve(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: URL_TESTE, DIRECT_URL: URL_TESTE },
    stdio: "pipe",
  });
}
