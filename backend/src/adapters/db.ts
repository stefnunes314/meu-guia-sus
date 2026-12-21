import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool, type PoolConfig } from "pg";
import { config } from "../lib/config.js";

/** Hosts que são a própria máquina ou a rede do Docker: o Postgres local não tem SSL. */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "db", "host.docker.internal"]);

/**
 * SSL liga sozinho para bancos remotos (Supabase, por exemplo) e fica desligado para o Postgres local.
 * `DATABASE_SSL=true` ou `false` força um dos dois.
 */
export function needsSsl(connectionString: string, override = process.env.DATABASE_SSL): boolean {
  if (override === "true") return true;
  if (override === "false") return false;
  try {
    return !LOCAL_HOSTS.has(new URL(connectionString).hostname);
  } catch {
    return false;
  }
}

/**
 * Tira da URL os parâmetros que o `pg` interpretaria por conta própria e que anulariam o `ssl` abaixo
 * (`sslmode=require` faria o driver validar o certificado da cadeia do Supabase) ou que só o Prisma entende (`pgbouncer`).
 */
export function cleanConnectionString(connectionString: string): string {
  try {
    const url = new URL(connectionString);
    for (const p of ["sslmode", "sslcert", "sslkey", "sslrootcert", "uselibpqcompat", "pgbouncer", "connection_limit", "schema"]) {
      url.searchParams.delete(p);
    }
    return url.toString();
  } catch {
    return connectionString;
  }
}

export function buildPoolConfig(connectionString: string, env: NodeJS.ProcessEnv = process.env): PoolConfig {
  return {
    connectionString: cleanConnectionString(connectionString),
    max: Number(env.DATABASE_POOL_MAX) || 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    // Pedido do projeto: aceita o certificado do banco remoto sem validar a cadeia (o pooler do Supabase usa uma CA própria).
    ssl: needsSsl(connectionString, env.DATABASE_SSL) ? { rejectUnauthorized: false } : undefined,
  };
}

export interface Db {
  prisma: PrismaClient;
  pool: Pool;
  close: () => Promise<void>;
}

/** Abre o pool de conexões (`pg`) e entrega ao Prisma como adaptador. Todas as consultas continuam parametrizadas. */
export function createDb(connectionString: string): Db {
  if (!connectionString) throw new Error("DATABASE_URL não está definida. Veja o config/.env.example.");
  const pool = new Pool(buildPoolConfig(connectionString));
  // Um erro numa conexão ociosa não pode derrubar o processo.
  pool.on("error", (e) => console.error("[db] erro numa conexão ociosa:", e.name));
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  return { prisma, pool, close: async () => { await prisma.$disconnect(); } };
}

const db = createDb(config.databaseUrl);
export const prisma = db.prisma;
export const pool = db.pool;
export const closeDb = db.close;
