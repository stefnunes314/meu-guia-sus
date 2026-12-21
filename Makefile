.DEFAULT_GOAL := help
.PHONY: help setup install env dev dev-api dev-web test typecheck build check start \
        db-up db-down schema-sql db-migrate db-deploy db-studio cnes-importar smoke clean site-hostgator \
        docker-up docker-up-local docker-down docker-logs

help: ## Lista os comandos disponíveis
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z_-]+:.*## / {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

# ---------- primeira vez ----------
setup: install env db-deploy cnes-importar ## Prepara tudo do zero: dependências, config/.env, tabelas e unidades do CNES do Brasil
	@echo "\nPronto. Edite config/.env (GEMINI_API_KEY) e rode: make dev"

install: ## Instala as dependências do back e do front
	npm install

env: ## Cria config/.env a partir do exemplo, se ainda não existir
	@if [ -f config/.env ]; then echo "config/.env já existe, nada a fazer."; \
	else cp config/.env.example config/.env && echo "Criado config/.env. Preencha GEMINI_API_KEY."; fi

# ---------- desenvolvimento ----------
dev: ## Sobe API (3001) e front (5173) juntos
	npm run dev

dev-api: ## Sobe só a API
	npm run dev -w backend

dev-web: ## Sobe só o front
	npm run dev -w frontend

# ---------- qualidade ----------
test: db-up ## Roda os testes (sobe o PostgreSQL local de teste, se precisar)
	npm test

typecheck: ## Confere os tipos do backend e do frontend
	cd backend && npx tsc --noEmit
	cd frontend && npx tsc --noEmit

build: ## Gera os builds de produção (frontend/dist e backend/dist)
	npm run build

check: typecheck test build ## Roda tudo antes de commitar: tipos, testes e build

start: build ## Compila e roda em modo produção (API serve o front)
	npm start

# ---------- banco ----------
db-up: ## Sobe o PostgreSQL local (porta 5433) para desenvolver e testar sem Supabase
	docker compose --env-file config/.env --profile local-db up -d --wait db

db-down: ## Para o PostgreSQL local (os dados ficam no volume)
	docker compose --env-file config/.env --profile local-db stop db

schema-sql: ## Regenera database/schema.sql (para o SQL Editor do Supabase) a partir das migrações
	node database/build-schema.mjs

db-migrate: ## Cria e aplica uma migração a partir do schema.prisma (depois rode make schema-sql)
	npm run db:migrate

db-deploy: ## Aplica as migrações existentes (sem criar novas)
	npm run db:deploy

db-studio: ## Abre o Prisma Studio para ver os dados
	npm run db:studio -w backend


cnes-importar: ## Baixa o CNES do Brasil inteiro (~60 MB) e atualiza as unidades no banco. Rode quando quiser atualizar
	npm run cnes:importar -w backend

# ---------- utilitários ----------
smoke: ## Testa o Gemini de verdade com 4 perguntas (precisa da chave)
	npm run smoke:gemini

site-hostgator: ## Gera hostgator.zip com o site para o public_html (precisa de config/.env.production com VITE_API_URL)
	@grep -q '^VITE_API_URL=https://' config/.env.production 2>/dev/null || (echo "Crie config/.env.production com VITE_API_URL=https://... (endereço da API)"; exit 1)
	npm run build -w frontend
	rm -f hostgator.zip
	cd frontend/dist && zip -qr -X ../../hostgator.zip . -x '.DS_Store' '*/.DS_Store'
	@echo "Pronto: hostgator.zip. Envie e extraia o CONTEÚDO dentro do public_html (o .htaccess vai junto)."
clean: ## Apaga os builds (dist). Não mexe em banco nem node_modules
	rm -rf backend/dist frontend/dist hostgator.zip

# ---------- Docker (veja DOCKER.md) ----------
COMPOSE := docker compose --env-file config/.env

docker-up: ## Constrói a imagem e sobe a aplicação em segundo plano (http://localhost:3001)
	@[ -f config/.env ] || (echo "Falta config/.env. Rode: make env"; exit 1)
	$(COMPOSE) up -d --build
	@echo "No ar. Logs: make docker-logs"

docker-up-local: ## Sobe a aplicação com um Postgres local no lugar do Supabase
	@[ -f config/.env ] || (echo "Falta config/.env. Rode: make env"; exit 1)
	DATABASE_URL=postgresql://postgres:postgres@db:5432/meu_guia DIRECT_URL=postgresql://postgres:postgres@db:5432/meu_guia $(COMPOSE) --profile local-db up -d --build
docker-down: ## Para e remove o contêiner (os dados ficam no banco)
	$(COMPOSE) down

docker-logs: ## Acompanha os logs do contêiner
	$(COMPOSE) logs -f --tail=100 app

