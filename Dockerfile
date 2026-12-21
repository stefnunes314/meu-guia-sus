# syntax=docker/dockerfile:1.7
#
# Imagem única: a API (Node + Express) já serve o front (React) compilado.
# Três estágios, para a imagem final levar só o necessário para rodar.

ARG NODE_VERSION=22

# ---------- 1) build: instala tudo, gera o Prisma e compila front e back ----------
FROM node:${NODE_VERSION}-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# Primeiro só os manifestos: o cache das dependências não se perde a cada mudança de código.
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci

COPY config/tsconfig.base.json config/
COPY backend backend
COPY frontend frontend
RUN npx prisma generate --schema backend/prisma/schema.prisma

# O ID do cliente do Google é público e precisa estar no JavaScript do navegador, por isso entra na hora do build.
ARG VITE_GOOGLE_CLIENT_ID=""
ENV VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID}
RUN npm run build -w frontend && npm run build -w backend

# ---------- 2) deps: só as dependências de produção do back-end ----------
FROM node:${NODE_VERSION}-bookworm-slim AS prod-deps
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --omit=dev --workspace=backend
COPY backend/prisma backend/prisma
RUN npx prisma generate --schema backend/prisma/schema.prisma

# ---------- 3) runtime: a imagem que roda ----------
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates tini \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    PORT=3001 \
    CHECKPOINT_DISABLE=1 \
    PRISMA_HIDE_UPDATE_MESSAGE=1

WORKDIR /app
# --chown nas cópias (e não um `chown -R` depois): evita duplicar os ~300 MB de node_modules em outra camada.
COPY --chown=node:node --from=prod-deps /app/node_modules node_modules
# Dependências que o npm não pôde subir para a raiz (versão diferente) ficam aqui.
COPY --chown=node:node --from=prod-deps /app/backend/node_modules backend/node_modules
COPY --chown=node:node package.json ./
COPY --chown=node:node backend/package.json backend/
COPY --chown=node:node --from=build /app/backend/dist backend/dist
COPY --chown=node:node --from=build /app/frontend/dist frontend/dist
COPY --chown=node:node backend/prisma backend/prisma
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh


USER node
WORKDIR /app/backend
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# tini encerra o processo direito (SIGTERM) e evita processos zumbis.
ENTRYPOINT ["/usr/bin/tini", "--", "docker-entrypoint.sh"]
CMD ["node", "dist/index.js"]
