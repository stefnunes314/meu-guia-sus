-- ============================================================================
-- Meu Guia SUS: esquema do banco (PostgreSQL / Supabase)
--
-- ARQUIVO GERADO por "make schema-sql" a partir de backend/prisma/migrations. Não edite aqui:
-- altere o schema.prisma, crie uma migração e gere este arquivo de novo.
--
-- COMO USAR NO SUPABASE
--   1. Abra o SQL Editor e rode este arquivo inteiro, uma única vez, num banco vazio.
--   2. Se for usar também "prisma migrate deploy", avise o Prisma de que o esquema já existe:
--        npx prisma migrate resolve --applied 20261221000000_init
--        npx prisma migrate resolve --applied 20261221000100_rls_and_checks
--        npx prisma migrate resolve --applied 20261221000200_cnes_por_municipio
--        npx prisma migrate resolve --applied 20261221000300_cnes_nacional
--        npx prisma migrate resolve --applied 20261221000400_sem_audio_imagem
--        npx prisma migrate resolve --applied 20261221000500_sem_checkin
--        npx prisma migrate resolve --applied 20261221000600_sem_painel
--      (ou use só um dos caminhos: SQL Editor OU migrate deploy, nunca os dois sobre o mesmo banco vazio).
--   3. Carregue as unidades de saúde: make cnes-importar
--
-- Tabelas com RLS ligado e sem policies: só o back-end (papel "postgres") acessa. A API de dados do Supabase fica fechada.
-- ============================================================================

-- ---------- migração 20261221000000_init ----------
-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "google_sub" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "picture" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contacts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "display_name" TEXT NOT NULL,
    "user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "profiles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "contact_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "relation" TEXT NOT NULL,
    "bond" TEXT,
    "age_group" TEXT NOT NULL,
    "neighborhood" TEXT NOT NULL,
    "cep" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "profile_id" UUID NOT NULL,
    "client_message_id" TEXT,
    "author" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "media_type" TEXT,
    "media_path" TEXT,
    "priority" TEXT,
    "service_type" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cases" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "profile_id" UUID NOT NULL,
    "priority" TEXT NOT NULL,
    "priority_rank" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ABERTO',
    "summary" TEXT NOT NULL,
    "neighborhood" TEXT NOT NULL,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "source_message_id" UUID,
    "reported_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "health_record_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "profile_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "from_image" BOOLEAN NOT NULL DEFAULT false,
    "last_reported_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "health_record_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "facilities" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "cnes_code" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "neighborhood" TEXT NOT NULL,
    "cep" TEXT,
    "city" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "is_public" BOOLEAN NOT NULL,

    CONSTRAINT "facilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "facility_statuses" (
    "facility_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SEM_INFO',
    "note" TEXT,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "facility_statuses_pkey" PRIMARY KEY ("facility_id")
);

-- CreateTable
CREATE TABLE "campaigns" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "theme" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "target_neighborhood" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "geocode_cache" (
    "query" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "label" TEXT,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "geocode_cache_pkey" PRIMARY KEY ("query")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_google_sub_key" ON "users"("google_sub");

-- CreateIndex
CREATE UNIQUE INDEX "contacts_user_id_key" ON "contacts"("user_id");

-- CreateIndex
CREATE INDEX "profiles_contact_id_idx" ON "profiles"("contact_id");

-- CreateIndex
CREATE INDEX "messages_profile_id_created_at_idx" ON "messages"("profile_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "messages_profile_id_client_message_id_key" ON "messages"("profile_id", "client_message_id");

-- CreateIndex
CREATE INDEX "cases_priority_rank_reported_at_idx" ON "cases"("priority_rank", "reported_at");

-- CreateIndex
CREATE INDEX "cases_profile_id_status_idx" ON "cases"("profile_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "health_record_items_profile_id_kind_label_key" ON "health_record_items"("profile_id", "kind", "label");

-- CreateIndex
CREATE UNIQUE INDEX "facilities_cnes_code_key" ON "facilities"("cnes_code");

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cases" ADD CONSTRAINT "cases_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "health_record_items" ADD CONSTRAINT "health_record_items_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facility_statuses" ADD CONSTRAINT "facility_statuses_facility_id_fkey" FOREIGN KEY ("facility_id") REFERENCES "facilities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------- migração 20261221000100_rls_and_checks ----------
-- Integridade dos campos de texto que funcionam como "enum" (os mesmos valores validados pelo Zod em src/domain/types.ts).
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_relation_check" CHECK ("relation" IN ('TITULAR', 'DEPENDENTE'));

ALTER TABLE "messages" ADD CONSTRAINT "messages_author_check" CHECK ("author" IN ('CIDADAO', 'AGENTE', 'CHECKIN', 'EQUIPE', 'CAMPANHA'));
ALTER TABLE "messages" ADD CONSTRAINT "messages_priority_check" CHECK ("priority" IS NULL OR "priority" IN ('VERMELHO', 'AMARELO', 'VERDE'));
ALTER TABLE "messages" ADD CONSTRAINT "messages_media_type_check" CHECK ("media_type" IS NULL OR "media_type" IN ('IMAGE', 'AUDIO'));

ALTER TABLE "cases" ADD CONSTRAINT "cases_priority_check" CHECK ("priority" IN ('VERMELHO', 'AMARELO', 'VERDE'));
ALTER TABLE "cases" ADD CONSTRAINT "cases_priority_rank_check" CHECK ("priority_rank" BETWEEN 0 AND 2);
ALTER TABLE "cases" ADD CONSTRAINT "cases_status_check" CHECK ("status" IN ('ABERTO', 'EM_ACOMPANHAMENTO', 'RESOLVIDO'));

ALTER TABLE "health_record_items" ADD CONSTRAINT "health_record_items_kind_check" CHECK ("kind" IN ('CONDICAO_SINTOMA', 'MEDICAMENTO_CUIDADO'));

ALTER TABLE "facilities" ADD CONSTRAINT "facilities_type_check" CHECK ("type" IN ('UBS', 'UPA', 'HOSPITAL', 'CAPS', 'FARMACIA'));
ALTER TABLE "facility_statuses" ADD CONSTRAINT "facility_statuses_status_check" CHECK ("status" IN ('DISPONIVEL', 'ATENCAO', 'SEM_INFO'));

-- Row Level Security (RLS).
-- Só o back-end acessa estes dados, usando a conexão do papel "postgres" (dono das tabelas, que ignora o RLS).
-- Com o RLS ligado e nenhuma policy criada, os papéis públicos do Supabase (anon e authenticated), que usam a API de dados
-- automática (PostgREST), não enxergam nem alteram nada. Não crie policies sem uma regra clara de quem pode ver o quê.
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "contacts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cases" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "health_record_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "facilities" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "facility_statuses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "campaigns" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "geocode_cache" ENABLE ROW LEVEL SECURITY;

-- Camada extra, só onde existem os papéis do Supabase: tira também as permissões dos papéis públicos e
-- protege a tabela de controle das migrações do Prisma (que só existe depois do primeiro `migrate deploy`).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;
  END IF;
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY';
  END IF;
END
$$;

-- ---------- migração 20261221000200_cnes_por_municipio ----------
-- Unidades do CNES por município: a busca por CEP passa a carregar as unidades do município do CEP (ex.: Maricá),
-- e não só as de São Gonçalo.

-- As unidades que já estão no banco são todas de São Gonçalo (330490).
ALTER TABLE "facilities" ADD COLUMN "ibge_code" TEXT NOT NULL DEFAULT '330490';
ALTER TABLE "facilities" ALTER COLUMN "ibge_code" DROP DEFAULT;
CREATE INDEX "facilities_ibge_code_idx" ON "facilities"("ibge_code");

CREATE TABLE "cnes_municipalities" (
    "ibge_code" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "facility_count" INTEGER NOT NULL,
    "loaded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cnes_municipalities_pkey" PRIMARY KEY ("ibge_code")
);
ALTER TABLE "cnes_municipalities" ENABLE ROW LEVEL SECURITY;

-- Banco que já tem as unidades de São Gonçalo: marca o município como carregado.
INSERT INTO "cnes_municipalities" ("ibge_code", "city", "facility_count")
SELECT '330490', 'São Gonçalo', count(*) FROM "facilities" HAVING count(*) > 0;

-- O cache de CEP passa a guardar o município. As linhas antigas não têm essa informação: como é só cache, recomeça vazio.
DELETE FROM "geocode_cache";
ALTER TABLE "geocode_cache" ADD COLUMN "city" TEXT,
ADD COLUMN "ibge_code" TEXT;

-- Mesma proteção da migração anterior para a tabela nova (papéis públicos do Supabase).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "cnes_municipalities" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON "cnes_municipalities" FROM authenticated;
  END IF;
END
$$;

-- ---------- migração 20261221000300_cnes_nacional ----------
-- Unidades do Brasil inteiro, importadas do arquivo nacional do CNES (`make cnes-importar`).
-- Sai o carregamento sob demanda por município: a busca usa só o banco.
DROP TABLE "cnes_municipalities";
ALTER TABLE "geocode_cache" DROP COLUMN "city", DROP COLUMN "ibge_code";

-- A busca por CEP filtra por uma caixa em volta do ponto antes de calcular as distâncias.
CREATE INDEX "facilities_lat_lng_idx" ON "facilities"("lat", "lng");

-- ---------- migração 20261221000400_sem_audio_imagem ----------
-- O chat passa a aceitar só texto: saem os campos de anexo (áudio e imagem).
-- A restrição CHECK de media_type sai junto com a coluna.
ALTER TABLE "messages" DROP COLUMN "media_path",
DROP COLUMN "media_type";

ALTER TABLE "health_record_items" DROP COLUMN "from_image";

-- ---------- migração 20261221000500_sem_checkin ----------
-- Sai o "Simular Check-in": o autor CHECKIN deixa de existir.
DELETE FROM "messages" WHERE "author" = 'CHECKIN';
ALTER TABLE "messages" DROP CONSTRAINT "messages_author_check";
ALTER TABLE "messages" ADD CONSTRAINT "messages_author_check" CHECK ("author" IN ('CIDADAO', 'AGENTE', 'EQUIPE', 'CAMPANHA'));

-- ---------- migração 20261221000600_sem_painel ----------
-- Sai o Painel da Equipe: campanhas, situação das unidades, respostas da equipe e posição dos casos no mapa.
-- Os casos continuam, como alertas da Carteira Viva.
DROP TABLE "facility_statuses";
DROP TABLE "campaigns";

ALTER TABLE "cases" DROP COLUMN "lat",
DROP COLUMN "lng";

-- Mensagens só do cidadão e do agente.
DELETE FROM "messages" WHERE "author" NOT IN ('CIDADAO', 'AGENTE');
ALTER TABLE "messages" DROP CONSTRAINT "messages_author_check";
ALTER TABLE "messages" ADD CONSTRAINT "messages_author_check" CHECK ("author" IN ('CIDADAO', 'AGENTE'));
