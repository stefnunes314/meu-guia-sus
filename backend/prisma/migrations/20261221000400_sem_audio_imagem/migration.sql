-- O chat passa a aceitar só texto: saem os campos de anexo (áudio e imagem).
-- A restrição CHECK de media_type sai junto com a coluna.
ALTER TABLE "messages" DROP COLUMN "media_path",
DROP COLUMN "media_type";

ALTER TABLE "health_record_items" DROP COLUMN "from_image";
