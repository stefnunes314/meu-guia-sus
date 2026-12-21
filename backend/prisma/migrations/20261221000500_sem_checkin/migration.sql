-- Sai o "Simular Check-in": o autor CHECKIN deixa de existir.
DELETE FROM "messages" WHERE "author" = 'CHECKIN';
ALTER TABLE "messages" DROP CONSTRAINT "messages_author_check";
ALTER TABLE "messages" ADD CONSTRAINT "messages_author_check" CHECK ("author" IN ('CIDADAO', 'AGENTE', 'EQUIPE', 'CAMPANHA'));
