import { describe, expect, it } from "vitest";
import { buildPoolConfig, cleanConnectionString, needsSsl } from "../../src/adapters/db.js";
import { isUuid, assertUuid } from "../../src/lib/ids.js";
import { prisma } from "../helpers.js";

const SUPABASE = "postgresql://postgres.abcdef:senha@aws-0-sa-east-1.pooler.supabase.com:6543/postgres";

describe("needsSsl", () => {
  it("liga para bancos remotos (Supabase)", () => {
    expect(needsSsl(SUPABASE, undefined)).toBe(true);
    expect(needsSsl("postgresql://u:p@db.abcdef.supabase.co:5432/postgres", undefined)).toBe(true);
  });

  it.each([
    "postgresql://postgres:postgres@localhost:5433/meu_guia",
    "postgresql://postgres:postgres@127.0.0.1:5432/meu_guia",
    "postgresql://postgres:postgres@db:5432/meu_guia",
    "postgresql://postgres:postgres@host.docker.internal:5432/meu_guia",
  ])("fica desligado para o Postgres local: %s", (url) => {
    expect(needsSsl(url, undefined)).toBe(false);
  });

  it("DATABASE_SSL força um dos dois lados; URL inválida não liga", () => {
    expect(needsSsl("postgresql://u:p@localhost/x", "true")).toBe(true);
    expect(needsSsl(SUPABASE, "false")).toBe(false);
    expect(needsSsl("isto não é uma url", undefined)).toBe(false);
  });
});

describe("cleanConnectionString", () => {
  it("tira sslmode e pgbouncer, que anulariam o ssl do pool ou só o Prisma entende", () => {
    const limpa = cleanConnectionString(`${SUPABASE}?pgbouncer=true&sslmode=require&connection_limit=1&application_name=meu-guia`);
    expect(limpa).not.toMatch(/sslmode|pgbouncer|connection_limit/);
    expect(limpa).toContain("application_name=meu-guia"); // o resto fica
    expect(limpa).toContain("pooler.supabase.com:6543");
  });
  it("não altera usuário, senha, host e banco", () => {
    const u = new URL(cleanConnectionString(SUPABASE));
    expect([u.username, u.password, u.hostname, u.pathname]).toEqual(["postgres.abcdef", "senha", "aws-0-sa-east-1.pooler.supabase.com", "/postgres"]);
  });
});

describe("buildPoolConfig", () => {
  it("remoto: ssl com rejectUnauthorized false e limite de conexões", () => {
    const c = buildPoolConfig(`${SUPABASE}?sslmode=require`, {} as NodeJS.ProcessEnv);
    expect(c.ssl).toEqual({ rejectUnauthorized: false });
    expect(c.max).toBe(10);
    expect(c.connectionString).not.toMatch(/sslmode/);
  });
  it("local: sem ssl; DATABASE_POOL_MAX ajusta o pool", () => {
    const c = buildPoolConfig("postgresql://postgres:postgres@localhost:5433/x", { DATABASE_POOL_MAX: "4" } as NodeJS.ProcessEnv);
    expect(c.ssl).toBeUndefined();
    expect(c.max).toBe(4);
  });
});

describe("conexão real com o PostgreSQL de teste", () => {
  it("responde e usa parâmetros posicionais (sem concatenar texto)", async () => {
    const malicioso = "x'; DROP TABLE users; --";
    const r = await prisma.$queryRaw<Array<{ eco: string }>>`SELECT ${malicioso}::text AS eco`;
    expect(r[0].eco).toBe(malicioso); // voltou como dado, não foi executado
    expect(await prisma.user.count()).toBeGreaterThanOrEqual(0); // a tabela continua lá
  });
});

describe("ids UUID", () => {
  it("reconhece UUID e rejeita o resto", () => {
    expect(isUuid("d0000000-0000-4000-8000-000000000001")).toBe(true);
    expect(isUuid(crypto.randomUUID())).toBe(true);
    for (const ruim of ["nao-existe", "", "123", "p-ana", "d0000000-0000-4000-8000-00000000000", null, undefined, 42, "'; DROP TABLE users; --"]) {
      expect(isUuid(ruim), String(ruim)).toBe(false);
    }
  });
  it("assertUuid responde 404 com a mensagem pedida", () => {
    expect(() => assertUuid("abc", "Perfil não encontrado.")).toThrowError("Perfil não encontrado.");
    try { assertUuid("abc", "x"); } catch (e) { expect((e as { status: number }).status).toBe(404); }
  });
});
