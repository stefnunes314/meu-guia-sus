import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { makeProfile, prisma, resetDb } from "../helpers.js";

beforeEach(resetDb);

const TABELAS = ["users", "contacts", "profiles", "messages", "cases", "health_record_items", "facilities", "geocode_cache"];

describe("esquema PostgreSQL aplicado pelas migrações", () => {
  it("todas as tabelas existem, com RLS ligado e sem nenhuma policy (só o back-end acessa)", async () => {
    const rows = await prisma.$queryRaw<Array<{ tablename: string; rowsecurity: boolean }>>`
      SELECT tablename::text AS tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' ORDER BY tablename`;
    expect(rows.map((r) => r.tablename).sort()).toEqual([...TABELAS].sort());
    expect(rows.every((r) => r.rowsecurity)).toBe(true);
    const policies = await prisma.$queryRaw<Array<{ n: bigint }>>`SELECT count(*) AS n FROM pg_policies WHERE schemaname = 'public'`;
    expect(Number(policies[0].n)).toBe(0);
  });

  it("a tabela de controle das migrações também tem RLS", async () => {
    const r = await prisma.$queryRaw<Array<{ rowsecurity: boolean }>>`SELECT rowsecurity FROM pg_tables WHERE tablename = '_prisma_migrations'`;
    expect(r[0].rowsecurity).toBe(true);
  });

  it("ids são UUID gerados pelo banco (gen_random_uuid) e datas são TIMESTAMPTZ", async () => {
    const cols = await prisma.$queryRaw<Array<{ table_name: string; column_name: string; data_type: string; column_default: string | null }>>`
      SELECT table_name::text AS table_name, column_name::text AS column_name, data_type::text AS data_type, column_default::text AS column_default FROM information_schema.columns WHERE table_schema = 'public'`;
    const ids = cols.filter((c) => c.column_name === "id" && c.table_name !== "_prisma_migrations");
    expect(ids.length).toBeGreaterThanOrEqual(7);
    expect(ids.every((c) => c.data_type === "uuid" && c.column_default === "gen_random_uuid()")).toBe(true);
    const datas = cols.filter((c) => c.column_name.endsWith("_at") && c.table_name !== "_prisma_migrations");
    expect(datas.length).toBeGreaterThan(5);
    expect(datas.every((c) => c.data_type === "timestamp with time zone")).toBe(true);
    const flags = cols.filter((c) => ["is_public"].includes(c.column_name));
    expect(flags.every((c) => c.data_type === "boolean")).toBe(true);
  });

  it("o banco gera o id sozinho quando o código não informa", async () => {
    const c = await prisma.contact.create({ data: { displayName: "t" } });
    expect(c.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });

  it("client_message_id é único por perfil: a mesma chave não entra duas vezes (idempotência)", async () => {
    const p = await makeProfile();
    const data = { profileId: p.id, clientMessageId: "chave-1", author: "CIDADAO", text: "oi" };
    await prisma.message.create({ data });
    await expect(prisma.message.create({ data })).rejects.toMatchObject({ code: "P2002" });
    const outro = await makeProfile({ name: "Outro" });
    await expect(prisma.message.create({ data: { ...data, profileId: outro.id } })).resolves.toBeTruthy(); // outro perfil, mesma chave: ok
  });

  it("mensagens sem chave (agente) podem se repetir: NULL não conflita", async () => {
    const p = await makeProfile();
    await prisma.message.create({ data: { profileId: p.id, author: "AGENTE", text: "a" } });
    await expect(prisma.message.create({ data: { profileId: p.id, author: "AGENTE", text: "b" } })).resolves.toBeTruthy();
  });

  it("CHECK recusa valores fora do combinado", async () => {
    const p = await makeProfile();
    const caso = { profileId: p.id, priorityRank: 0, summary: "x", neighborhood: "Rio do Ouro" };
    await expect(prisma.case.create({ data: { ...caso, priority: "AZUL" } })).rejects.toThrow();
    await expect(prisma.case.create({ data: { ...caso, priority: "VERMELHO", status: "QUALQUER" } })).rejects.toThrow();
    await expect(prisma.case.create({ data: { ...caso, priority: "VERMELHO", priorityRank: 7 } })).rejects.toThrow();
    await expect(prisma.message.create({ data: { profileId: p.id, author: "ROBO", text: "x" } })).rejects.toThrow();
    await expect(prisma.profile.create({ data: { contactId: p.contactId, name: "x", relation: "AMIGO", ageGroup: "a", neighborhood: "bb" } })).rejects.toThrow();
    await expect(prisma.facility.create({ data: { cnesCode: 1, name: "x", type: "BARRACA", address: "a", neighborhood: "n", city: "c", ibgeCode: "330490", lat: 0, lng: 0, isPublic: true } })).rejects.toThrow();
    // valores válidos continuam passando
    await expect(prisma.case.create({ data: { ...caso, priority: "VERMELHO" } })).resolves.toBeTruthy();
  });

  it("apagar um perfil leva junto mensagens, casos e itens (CASCADE)", async () => {
    const p = await makeProfile();
    await prisma.message.create({ data: { profileId: p.id, author: "AGENTE", text: "a" } });
    await prisma.case.create({ data: { profileId: p.id, priority: "AMARELO", priorityRank: 1, summary: "x", neighborhood: "n" } });
    await prisma.healthRecordItem.create({ data: { profileId: p.id, kind: "CONDICAO_SINTOMA", label: "tosse" } });
    await prisma.profile.delete({ where: { id: p.id } });
    expect(await prisma.message.count()).toBe(0);
    expect(await prisma.case.count()).toBe(0);
    expect(await prisma.healthRecordItem.count()).toBe(0);
  });

  it("o database/schema.sql contém todas as migrações, na ordem (não ficou desatualizado)", () => {
    const raiz = path.resolve(__dirname, "../../..");
    const schema = fs.readFileSync(path.join(raiz, "database/schema.sql"), "utf8");
    const dir = path.join(raiz, "backend/prisma/migrations");
    const nomes = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
    expect(nomes.length).toBeGreaterThanOrEqual(2);
    let pos = -1;
    for (const n of nomes) {
      const sql = fs.readFileSync(path.join(dir, n, "migration.sql"), "utf8").trimEnd();
      const i = schema.indexOf(sql);
      expect(i, `migração ${n} ausente ou fora de ordem em database/schema.sql. Rode: make schema-sql`).toBeGreaterThan(pos);
      pos = i;
    }
  });
});
