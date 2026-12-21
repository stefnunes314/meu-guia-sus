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
