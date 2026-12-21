#!/bin/sh
# Aplica as migrações do banco e só então sobe o servidor. Se a migração falhar, o contêiner não sobe.
set -e

echo "[docker] aplicando migrações do banco..."
../node_modules/.bin/prisma migrate deploy

exec "$@"
