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
