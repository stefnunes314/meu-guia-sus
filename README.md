# Meu Guia SUS

Agente comunitário digital do SUS. A pessoa conversa por texto com um agente que reconhece sinais de alerta, indica a unidade pública de saúde mais próxima e organiza o cuidado da família na Carteira Viva.

A demonstração usa como referência Rio do Ouro, em São Gonçalo/RJ, mas as unidades de saúde cobrem o Brasil inteiro (CNES).

> O agente orienta e ajuda a navegar no SUS. Ele não diagnostica, não prescreve e não substitui avaliação profissional. Em sinal de gravidade, manda procurar UPA/pronto-socorro ou ligar para o SAMU (192).

## O que tem

| Área | Rota | O que faz |
|---|---|---|
| Chat do Agente | botão flutuante | Conversa por texto. Classifica cada relato em Vermelho, Amarelo ou Verde e cita a unidade real mais próxima, com o botão "Ver no mapa". |
| Onde Ir & Direitos SUS | `/onde-ir` | Busca por CEP ou bairro, filtro por tipo de serviço (UBS, UPA, CAPS, vacinas e remédios) e mapa. Cartões com os direitos do SUS e o botão "Perguntar ao Agente". |
| Minha Carteira Viva | `/carteira` | Resumo de cada perfil: condições e medicamentos citados, alertas Amarelo e Vermelho e linha do tempo. Exige login com Google. |

### Regras de segurança do agente

- **Regras antes do modelo.** Palavras de alerta (dor no peito, falta de ar, desmaio, convulsão…) viram Vermelho, mesmo que a IA diga outra coisa. Vale sempre o nível mais alto.
- **Filtro de saída.** Respostas com diagnóstico, dose de remédio ou indicação de site e aplicativo externo são trocadas por uma resposta segura.
- **Sem IA, continua funcionando.** Se o Gemini cair ou demorar, as regras determinísticas respondem e a unidade indicada continua aparecendo.
- **Idempotência.** Cada mensagem leva um `clientMessageId`. Reenviar não duplica mensagem, caso nem chamada ao modelo.
- **Privacidade.** Logs só com metadados, nunca com o texto da pessoa.

## Tecnologias

- **Front-end:** React 18, Vite 5, TypeScript, Tailwind CSS 4, TanStack Query, React Router, Leaflet.
- **Back-end:** Node.js 20+, Express 4, TypeScript, Prisma 6 com o driver `pg`.
- **Banco:** PostgreSQL (Supabase), com RLS ligado em todas as tabelas.
- **IA:** Gemini (`@google/genai`), resposta em JSON validada por schema.
- **Login:** Google OAuth (Google Identity Services), sessão em cookie HttpOnly assinado.
- **Dados externos:** CNES (unidades de saúde), IBGE (nomes dos municípios), ViaCEP e OpenStreetMap/Nominatim (CEP → coordenadas).
- **Testes:** Vitest e Supertest, rodando num PostgreSQL local em Docker.

## Como rodar

Você precisa de Node.js 20+, Docker e um projeto no Supabase. O Supabase é opcional para desenvolver: veja [Banco local](#banco-local-sem-supabase).

```bash
make install        # dependências do back e do front
make env            # cria config/.env a partir de config/.env.example
# edite config/.env (veja "Variáveis de ambiente")
make db-deploy      # cria as tabelas no banco
make cnes-importar  # baixa as unidades de saúde do Brasil (~60 MB, alguns minutos)
make dev            # API em http://localhost:3001 e site em http://localhost:5173
```

`make setup` faz os quatro primeiros passos de uma vez. `make help` lista todos os comandos.

### Variáveis de ambiente

Ficam em `config/.env`, que o Git ignora. O modelo comentado está em [`config/.env.example`](config/.env.example).

| Variável | Para quê |
|---|---|
| `DATABASE_URL` | Conexão do app. No Supabase, use o *Transaction pooler* (porta 6543). |
| `DIRECT_URL` | Conexão das migrações. No Supabase, use o *Session pooler* (porta 5432). |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS` | O agente. Sem a chave, o chat responde só com as regras de segurança. |
| `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID` | Login com Google. É o mesmo valor nas duas, e ele é público. |
| `SESSION_SECRET` | Assina o cookie de sessão. Obrigatório em produção (`openssl rand -hex 32`). |
| `DEMO_MODE` | `true` liga `POST /api/demo/reset`, que apaga contas, perfis e conversas. Use `false` em servidor público. |
| `REGION_*` | Território de referência: centro do mapa e busca por bairro. |

O client secret do Google (`GOCSPX-…`) não é usado. Nunca coloque segredos em variáveis `VITE_*`, porque elas vão para o JavaScript do navegador.

### Banco local (sem Supabase)

```bash
make db-up   # PostgreSQL 16 em localhost:5433 (Docker)
```

Depois aponte `DATABASE_URL` e `DIRECT_URL` para `postgresql://postgres:postgres@localhost:5433/meu_guia` e siga os passos acima.

## Dados

### Unidades de saúde (CNES)

`make cnes-importar` baixa o arquivo nacional do CNES (`cnes_estabelecimentos_csv.zip`, Portal de Dados Abertos do SUS, atualizado todo dia). Ele grava no banco as cerca de 61 mil unidades públicas e ativas dos tipos que o app usa: UBS, UPA, hospital geral, CAPS e farmácia.

- A importação roda numa transação só: se algo falhar, o banco fica como estava.
- As unidades são atualizadas pelo código CNES, sem trocar o id. Unidades que saíram do CNES são removidas.
- Se o arquivo vier com menos da metade das unidades atuais, nada é alterado. Isso protege contra um download incompleto. Para gravar mesmo assim, use `npm run cnes:importar -w backend -- --forcar`.
- Coordenadas a mais de 60 km das outras unidades do mesmo município são descartadas como erro de cadastro.

A busca usa só o banco, nunca a API do CNES. Uma busca por CEP centra no ponto do CEP e lista as unidades a até 50 km, de qualquer município. Uma busca por bairro, sem CEP, procura só no município de referência (`REGION_IBGE_CODE`), porque o mesmo nome de bairro existe em muitas cidades.

Para atualizar, rode `make cnes-importar` de novo quando quiser.

### Esquema do banco

- As migrações ficam em `backend/prisma/migrations`. `make db-migrate` cria uma nova, e `make db-deploy` aplica as que faltam.
- [`database/schema.sql`](database/schema.sql) junta todas as migrações num arquivo só, para rodar no SQL Editor do Supabase. Regenere com `make schema-sql` depois de mudar o esquema.
- Todas as tabelas têm RLS ligado e nenhuma policy. Só o back-end, conectado como dono, acessa os dados. A API pública do Supabase não enxerga nada.

## Estrutura

```
backend/
  src/
    domain/      regras puras: classificador de risco, filtro de segurança, prompt, CNES
    services/    casos de uso do chat, unidades, carteira, importação do CNES
    use-cases/   login com Google (portas e casos de uso)
    adapters/    banco (Prisma + pg), Google, sessões JWT
    http/        rotas de login, cookies de contato
    routes/      rotas da API
  prisma/        schema.prisma e migrações
  scripts/       importação do CNES, teste real do Gemini
  tests/         testes (espelham src/)
frontend/src/
  pages/         Home, Onde Ir, Carteira
  components/    chat, mapa, cabeçalho, formulários
  api/           cliente da API e tipos
database/        schema.sql (todas as migrações num arquivo) e o gerador dele
config/          .env.example e tsconfig base
.kiro/specs/     requisitos, design e tarefas
```

## API

Todas as rotas ficam em `/api` e respondem JSON.

| Método e rota | O que faz |
|---|---|
| `GET /health` | Verificação de saúde |
| `POST /auth/google`, `GET /auth/me`, `POST /auth/logout` | Login com Google e sessão |
| `GET /profiles`, `POST /profiles` | Perfis do navegador ou da conta |
| `GET /chat/messages?profileId=`, `POST /chat/messages` | Conversa (`{ profileId, clientMessageId, text }`) |
| `GET /facilities?cep=&bairro=&tipo=` | Busca de unidades |
| `GET /rights` | Direitos do SUS |
| `GET /wallet/:profileId` | Carteira Viva (exige login) |
| `POST /demo/reset` | Zera a demonstração (só com `DEMO_MODE=true`) |

As rotas de escrita têm limite de requisições por IP.

## Testes

```bash
make test    # sobe o PostgreSQL de teste e roda os testes do back e do front
make check   # tipos, testes e build: rode antes de commitar
make smoke   # testa o Gemini de verdade com 4 perguntas (precisa da chave)
```

Os testes usam o banco `meu_guia_test` no PostgreSQL local. Eles nunca tocam o Supabase.

## Docker

```bash
make docker-up        # constrói a imagem e sobe em http://localhost:3001, usando o banco do config/.env
make docker-up-local  # o mesmo, com um PostgreSQL local no lugar do Supabase
make docker-logs      # acompanha os logs
make docker-down      # para o contêiner (os dados ficam no banco)
```

Uma imagem só serve a API e o site. Ela aplica as migrações ao subir, e o contêiner não guarda dados. Detalhes em [DOCKER.md](DOCKER.md).

## Limitações conhecidas

- **`DEMO_MODE=true` expõe uma rota sem autenticação** que apaga todos os dados de usuários.
- **O limite de requisições fica na memória do processo.** Com várias cópias da API, ele precisaria de Redis.
- **Os alertas da Carteira Viva não se fecham.** Um alerta Amarelo ou Vermelho continua ativo até o reset da demonstração, porque não há quem o marque como resolvido.
- **O agente indica unidades pelo bairro do perfil, dentro do município de referência.** Um perfil de outra cidade recebe as unidades mais próximas de Rio do Ouro; o Onde Ir, com CEP, funciona para qualquer lugar.
- **CEPs sem cadastro no ViaCEP não são localizados.** A busca volta vazia.
- **Coordenadas erradas dentro do próprio município, no CNES, não são detectadas.**
- **O SSL do banco não valida o certificado do servidor** (`rejectUnauthorized: false`). A conexão é cifrada, mas não protege contra um servidor falso.
