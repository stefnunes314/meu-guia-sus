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
