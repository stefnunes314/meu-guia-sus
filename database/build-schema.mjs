// Gera database/schema.sql juntando as migrações do Prisma, na ordem. Rode: make schema-sql
// O arquivo serve para colar no SQL Editor do Supabase. A fonte da verdade são as migrações em backend/prisma/migrations.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migrationsDir = path.join(root, "backend/prisma/migrations");
const out = path.join(root, "database/schema.sql");

const names = fs
  .readdirSync(migrationsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const header = `-- ============================================================================
-- Meu Guia SUS: esquema do banco (PostgreSQL / Supabase)
--
-- ARQUIVO GERADO por "make schema-sql" a partir de backend/prisma/migrations. Não edite aqui:
-- altere o schema.prisma, crie uma migração e gere este arquivo de novo.
--
-- COMO USAR NO SUPABASE
--   1. Abra o SQL Editor e rode este arquivo inteiro, uma única vez, num banco vazio.
--   2. Se for usar também "prisma migrate deploy", avise o Prisma de que o esquema já existe:
${names.map((n) => `--        npx prisma migrate resolve --applied ${n}`).join("\n")}
--      (ou use só um dos caminhos: SQL Editor OU migrate deploy, nunca os dois sobre o mesmo banco vazio).
--   3. Carregue as unidades de saúde: make cnes-importar
--
-- Tabelas com RLS ligado e sem policies: só o back-end (papel "postgres") acessa. A API de dados do Supabase fica fechada.
-- ============================================================================
`;

const body = names
  .map((n) => `\n-- ---------- migração ${n} ----------\n${fs.readFileSync(path.join(migrationsDir, n, "migration.sql"), "utf8").trimEnd()}\n`)
  .join("");

fs.writeFileSync(out, header + body);
console.log(`database/schema.sql gerado (${names.length} migrações).`);
