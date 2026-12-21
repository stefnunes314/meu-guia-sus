# Plano de Implementação

Ordem pensada para entregar primeiro o fluxo ponta a ponta (R11) e depois ampliar.

## Fase 0: Fundamentos
- [x] 0.1 Validar fonte dos dados do CNES para São Gonçalo/RJ e quantas unidades existem em Rio do Ouro (R8). Resultado na seção 10 do design
- [x] 0.2 Criar monorepo (npm workspaces): `backend/` (Node.js, Express, TypeScript) e `frontend/` (React, Vite, TypeScript), com Vitest e lint
- [x] 0.3 Modelar o schema Prisma e gerar a migração inicial (R4, R7)
- [x] 0.4 Criar `.env.example` (`GEMINI_API_KEY`, `DEMO_MODE`, `REGION_IBGE_CODE=330490`, `REGION_NEIGHBORHOOD=Rio do Ouro`, `DATABASE_URL`) e `.gitignore` (R8.4, R9, R10)
- [x] 0.5 Configurar proxy do Vite para `/api` e servir o build do React pelo Express em produção

## Fase 1: Núcleo de segurança e classificação
- [x] 1.1 Implementar `RiskClassifier` determinístico com normalização e negações (R2)
- [x] 1.2 Testes unitários do classificador com tabela de frases por nível (R2, RNF4)
- [x] 1.3 Implementar `SafetyFilter` e o bloco fixo Vermelho UPA/SAMU 192 (R1, R2.7)
- [x] 1.4 Testes unitários do `SafetyFilter` (R1)

## Fase 2: Integração com Gemini
- [x] 2.1 Cliente Gemini com prompt de sistema, `responseSchema`, timeout de 8 s e validação Zod (R2.1, R2.6). Falta validar com chave real: `npm run smoke:gemini`
- [x] 2.2 Suporte a imagem e áudio como entrada multimodal, com upload via multer e validação de MIME e tamanho (R3.11, R1.3)
- [x] 2.3 `MessageService`: idempotência, combinação `max(regras, modelo)`, fallback (R3.6, R3.8)
- [x] 2.4 Testes de integração com Gemini mockado (urgência, amarelo, verde, falha, duplicata)

## Fase 3: Seed e dados territoriais
- [x] 3.1 Script `seed-cnes` para São Gonçalo (arquivo local `backend/data/cnes-sao-goncalo.json`, 114 unidades públicas ativas; `--refresh` baixa de novo), marcando unidades de Rio do Ouro e vizinhos (R8.1, R8.2, R8.5)
- [x] 3.2 ~~Script `seed-demo` com perfis fictícios~~ Removido por decisão do produto: cada avaliador cria seus perfis (R4.4, R9.2)
- [x] 3.3 `FacilityService`: busca por CEP/bairro/tipo, Haversine, fallback por proximidade (R5.1 a R5.3)
- [x] 3.4 Endpoint `POST /api/demo/reset` protegido por `DEMO_MODE` (R10.1, R10.2)

## Fase 4: API da equipe e Carteira
- [x] 4.1 `ProfileUpdater` e `GET /api/wallet/:profileId` (R6)
- [x] 4.2 Criação e agrupamento de Casos a partir das mensagens (R7.9)
- [x] 4.3 `GET /api/team/cases` com ordenação determinística e filtros, com teste (R7.1, R7.2)
- [x] 4.4 `PATCH` de status do caso, `POST` de resposta ativa e de campanha (R7.5, R7.6, R7.8)
- [x] 4.5 `PATCH` de status e observação da unidade (R7.7, R5.4)
- [x] 4.6 Middlewares: helmet, rate limit, tratador central de erros (R3.8, R9.4)

## Fase 5: Interface (React)
- [x] 5.1 Layout, React Router, TanStack Query e contexto de contato/perfil ativo (R4)
- [x] 5.2 Chat: header, faixa de aviso, timeline, chips, composer com texto, áudio e imagem (R3, R1.4)
- [x] 5.3 Chat: estados de carregamento, erro, retry e polling (R3.6 a R3.9)
- [x] 5.4 Botão "Simular Check-in" e endpoint de check-in (R3.10)
- [x] 5.5 Tela Onde Ir & Direitos SUS com busca, lista, mapa e vitrine (R5)
- [x] 5.6 Botão "Perguntar ao Agente" abrindo o chat com contexto (R5.5)
- [x] 5.7 Tela Minha Carteira Viva com selos e estado vazio (R6)
- [x] 5.8 Painel Territorial: mapa, filtros, fila, modais, controle de unidade e campanha (R7)
- [x] 5.9 ~~Botão de reset na interface~~ Removido por decisão do produto. O reset fica só no endpoint (R10.1)
- [ ] 5.10 Revisão de acessibilidade e responsividade (RNF2, RNF3)

## Fase 6: Entrega
- [ ] 6.1 Teste ponta a ponta manual dos cenários Ana, Carlos e urgência (R11.1, R11.2)
- [ ] 6.2 Garantir que logs não contêm texto de mensagens e que não há segredos no Git (R9.3, R9.4)
- [ ] 6.3 Escrever `README.md` com instalação, variáveis, seed, reset e roteiro de teste (R10.4)
- [ ] 6.4 Publicar em host com disco persistente (ou migrar para Postgres) e validar a URL pública (R11.3)
- [ ] 6.5 Repositório público com histórico limpo antes de 21/12 às 23h59

## Fase 7: Login com Google (R12)
- [x] 7.1 Back-end em camadas: `adapters/` (Google, JWT, repositório de usuários), `use-cases/` e `http/authRoutes.ts`
- [x] 7.2 Rotas `POST /api/auth/google`, `GET /api/auth/me`, `POST /api/auth/logout`, com Zod e limite de tentativas
- [x] 7.3 Carteira Viva protegida no back-end (`requireAuth`)
- [x] 7.4 Front: `AuthContext`, `LoginModal`, `UserMenu` no cabeçalho e `RequireAuth` na rota da Carteira
- [x] 7.5 Testes (back-end e front)
- [ ] 7.6 Criar o ID de cliente OAuth no Google Cloud e preencher `GOOGLE_CLIENT_ID` e `VITE_GOOGLE_CLIENT_ID` (depende da conta Google do projeto)
- [x] 7.7 Usuários no banco (`PrismaUserRepository`) e ligação conta ↔ contato ↔ perfis (`linkContactToUser`), com mescla no login
- [x] 7.8 Perfis criados pelo usuário: `POST /api/profiles`, cookie de contato assinado, dono do perfil verificado no chat e na carteira (R4.4 a R4.6)
- [x] 7.9 Front: formulário de perfil no chat e na Carteira, sem perfis fictícios

## Fase 8: Agente guia dentro do site (R13)
- [x] 8.1 `inferNeed` (tipo de serviço pelo texto) e `locator` (unidade mais próxima em texto fixo, a partir do CNES)
- [x] 8.2 Unidades reais no prompt do modelo, com a regra de nunca indicar sites ou aplicativos externos
- [x] 8.3 Filtro que troca respostas que mandam para fora do site
- [x] 8.4 Botão "Ver no mapa" na resposta do agente (leva a `/onde-ir` filtrado)

## Fase 9: Docker (implantação e manutenção)
- [x] 9.1 `Dockerfile` em 3 estágios (build, dependências de produção, runtime), usuário sem privilégio, `tini` e healthcheck
- [x] 9.2 `docker-compose.yml` com volume para uploads, logs rotacionados e `SESSION_SECRET` obrigatório
- [x] 9.3 Subida automática: migrações (`prisma migrate deploy`) e carga das unidades do CNES quando o banco é novo
- [x] 9.4 `make docker-up | docker-down | docker-logs | docker-backup | docker-restore` e `DOCKER.md`
- [ ] 9.5 (pós-entrega) Armazenamento de objetos para uploads e Redis para o limite de requisições, para rodar mais de uma cópia da API
## Fase 10: Migração para PostgreSQL (Supabase)
- [x] 10.1 Prisma com provider `postgresql`, `pg` Pool em `src/adapters/db.ts` (SSL automático em host remoto) e `DATABASE_URL`/`DIRECT_URL`
- [x] 10.2 Esquema em snake_case com UUID, `timestamptz`, CHECKs e RLS ligado em todas as tabelas; migrações regeneradas
- [x] 10.3 `database/schema.sql` gerado das migrações (`make schema-sql`) para o SQL Editor do Supabase
- [x] 10.4 `database/seed.ts` idempotente: perfis de demonstração (Maria Silva, João Silva, Dona Ana) com `make seed`
- [x] 10.5 Resetar Demo em Postgres, mantendo as unidades do CNES
- [x] 10.6 Testes em Postgres local (`make db-up`, `make test`) e validação na instância real do Supabase
- [x] 10.7 Docker sem SQLite; `make docker-up-local` sobe com Postgres local
- [x] 10.13 Limpeza: removidos o seed dos perfis de demonstração (sem uso depois do Painel), a dependência `postgres` (sem uso) e as entradas de SQLite, uploads e backups do `.gitignore`/`.dockerignore`
- [x] 10.12 Removido o Painel da Equipe: página `/painel`, rotas `/api/team/*`, campanhas, situação das unidades, respostas da equipe e posição dos casos no mapa. Os casos ficam como alertas da Carteira Viva
- [x] 10.11 Removido o "Simular Check-in" (botão, `POST /api/chat/checkin` e o autor CHECKIN)
- [x] 10.10 Chat só com texto: removidos áudio, imagem, uploads (multer, `/uploads`, volume do Docker) e as colunas `media_type`, `media_path` e `from_image`
- [x] 10.9 Removidos o carregamento automático das unidades de São Gonçalo (`backend/data`) e o aviso de CEP não localizado (lista vazia)
- [x] 10.8 Unidades do Brasil inteiro: `make cnes-importar` baixa o arquivo nacional do CNES (~60 mil unidades públicas) e atualiza o banco em uma transação; a busca por CEP usa só o banco, com raio de 50 km em volta do ponto do CEP
