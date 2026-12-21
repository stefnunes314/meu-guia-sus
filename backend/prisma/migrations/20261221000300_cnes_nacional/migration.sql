-- Unidades do Brasil inteiro, importadas do arquivo nacional do CNES (`make cnes-importar`).
-- Sai o carregamento sob demanda por município: a busca usa só o banco.
DROP TABLE "cnes_municipalities";
ALTER TABLE "geocode_cache" DROP COLUMN "city", DROP COLUMN "ibge_code";

-- A busca por CEP filtra por uma caixa em volta do ponto antes de calcular as distâncias.
CREATE INDEX "facilities_lat_lng_idx" ON "facilities"("lat", "lng");
