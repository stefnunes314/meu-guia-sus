# Plano de Implementação

Ordem pensada para entregar primeiro o fluxo ponta a ponta (R11) e depois ampliar.

## Fase 0: Fundamentos
- [x] 0.1 Validar fonte dos dados do CNES para São Gonçalo/RJ e quantas unidades existem em Rio do Ouro (R8). Resultado na seção 10 do design
- [x] 0.2 Criar monorepo (npm workspaces): `apps/api` (Node.js, Express, TypeScript) e `apps/web` (React, Vite, TypeScript), com Vitest e lint
- [x] 0.3 Modelar o schema Prisma e gerar a migração inicial (R4, R7)
- [x] 0.4 Criar `.env.example` (`GEMINI_API_KEY`, `DEMO_MODE`, `REGION_IBGE_CODE=330490`, `REGION_NEIGHBORHOOD=Rio do Ouro`, `DATABASE_URL`) e `.gitignore` (R8.4, R9, R10)
- [x] 0.5 Configurar proxy do Vite para `/api` e servir o build do React pelo Express em produção

## Fase 1: Núcleo de segurança e classificação
- [x] 1.1 Implementar `RiskClassifier` determinístico com normalização e negações (R2)
- [x] 1.2 Testes unitários do classificador com tabela de frases por nível (R2, RNF4)
- [x] 1.3 Implementar `SafetyFilter` e o bloco fixo Vermelho UPA/SAMU 192 (R1, R2.7)
- [x] 1.4 Testes unitários do `SafetyFilter` (R1)

## Fase 2: Integração com Gemini
- [ ] 2.1 Cliente Gemini com prompt de sistema, `responseSchema`, timeout de 8 s e validação Zod (R2.1, R2.6)
- [ ] 2.2 Suporte a imagem e áudio como entrada multimodal, com upload via multer e validação de MIME e tamanho (R3.11, R1.3)
- [ ] 2.3 `MessageService`: idempotência, combinação `max(regras, modelo)`, fallback (R3.6, R3.8)
- [ ] 2.4 Testes de integração com Gemini mockado (urgência, amarelo, verde, falha, duplicata)

## Fase 3: Seed e dados territoriais
- [ ] 3.1 Script `seed-cnes` para São Gonçalo, com geocodificação e cache, marcando unidades de Rio do Ouro e vizinhos (R8.1, R8.2, R8.5)
- [ ] 3.2 Script `seed-demo` com perfis fictícios (Ana/mãe, Carlos) em Rio do Ouro (R9.2, R8.6)
- [ ] 3.3 `FacilityService`: busca por CEP/bairro/tipo, Haversine, fallback por proximidade (R5.1 a R5.3)
- [ ] 3.4 Endpoint `POST /api/demo/reset` protegido por `DEMO_MODE` (R10.1, R10.2)

## Fase 4: API da equipe e Carteira
- [ ] 4.1 `ProfileUpdater` e `GET /api/wallet/:profileId` (R6)
- [ ] 4.2 Criação e agrupamento de Casos a partir das mensagens (R7.9)
- [ ] 4.3 `GET /api/team/cases` com ordenação determinística e filtros, com teste (R7.1, R7.2)
- [ ] 4.4 `PATCH` de status do caso, `POST` de resposta ativa e de campanha (R7.5, R7.6, R7.8)
- [ ] 4.5 `PATCH` de status e observação da unidade (R7.7, R5.4)
- [ ] 4.6 Middlewares: helmet, rate limit, tratador central de erros (R3.8, R9.4)

## Fase 5: Interface (React)
- [ ] 5.1 Layout, React Router, TanStack Query e contexto de contato/perfil ativo (R4)
- [ ] 5.2 Chat: header, faixa de aviso, timeline, chips, composer com texto, áudio e imagem (R3, R1.4)
- [ ] 5.3 Chat: estados de carregamento, erro, retry e polling (R3.6 a R3.9)
- [ ] 5.4 Botão "Simular Check-in" e endpoint de check-in (R3.10)
- [ ] 5.5 Tela Onde Ir & Direitos SUS com busca, lista, mapa e vitrine (R5)
- [ ] 5.6 Botão "Perguntar ao Agente" abrindo o chat com contexto (R5.5)
- [ ] 5.7 Tela Minha Carteira Viva com selos e estado vazio (R6)
- [ ] 5.8 Painel Territorial: mapa, filtros, fila, modais, controle de unidade e campanha (R7)
- [x] 5.9 ~~Botão de reset na interface~~ Removido por decisão do produto. O reset fica só no endpoint (R10.1)
- [ ] 5.10 Revisão de acessibilidade e responsividade (RNF2, RNF3)

## Fase 6: Entrega
- [ ] 6.1 Teste ponta a ponta manual dos cenários Ana, Carlos e urgência (R11.1, R11.2)
- [ ] 6.2 Garantir que logs não contêm texto de mensagens e que não há segredos no Git (R9.3, R9.4)
- [ ] 6.3 Escrever `README.md` com instalação, variáveis, seed, reset e roteiro de teste (R10.4)
- [ ] 6.4 Publicar em host com disco persistente (ou migrar para Postgres) e validar a URL pública (R11.3)
- [ ] 6.5 Repositório público com histórico limpo antes de 21/12 às 23h59
