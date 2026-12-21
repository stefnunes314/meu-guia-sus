# Guia de desenvolvimento

Como rodar, configurar e manter o Meu Guia SUS. Para a apresentação do projeto, veja o [README](README.md). Para o Docker, veja o [DOCKER.md](DOCKER.md).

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
| `FRONTEND_URL`, `COOKIE_SAMESITE`, `VITE_API_URL` | Só quando o site e a API ficam em domínios diferentes. Veja [Site e API em domínios diferentes](#site-e-api-em-domínios-diferentes). |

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

A busca usa só o banco, nunca a API do CNES.
- Uma busca por CEP centra no ponto do CEP e lista as unidades a até 50 km, de qualquer município.
- Uma busca por bairro, sem CEP, procura só no município de referência (`REGION_IBGE_CODE`), porque o mesmo nome de bairro existe em muitas cidades.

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

## Site e API em domínios diferentes

Exemplo: o site em uma hospedagem de arquivos (HostGator) e a API no Render. A hospedagem compartilhada só serve arquivos, então a API precisa rodar em outro lugar.

**Na API (Render):**

| Variável | Valor |
|---|---|
| `FRONTEND_URL` | Endereço do site, sem barra no final. Ex.: `https://www.seudominio.com.br`. Vírgula separa vários. |
| `COOKIE_SAMESITE` | `none`, para o navegador mandar o cookie de login nas chamadas à API. |
| `COOKIE_SECURE` | `true`. Sem HTTPS a API não sobe com `COOKIE_SAMESITE=none`. |

Só os endereços de `FRONTEND_URL` podem chamar a API pelo navegador (CORS). Escritas vindas de qualquer outro site recebem 403.

**No site (HostGator):**

1. Crie `config/.env.production` com as duas variáveis do build:
   ```
   VITE_API_URL=https://meu-guia-sus.onrender.com
   VITE_GOOGLE_CLIENT_ID=<ID do cliente>.apps.googleusercontent.com
   ```
2. Gere o pacote: `make site-hostgator`. Ele cria o `hostgator.zip` na raiz, com os arquivos já na raiz do zip e o `.htaccess` incluído.
3. No Gerenciador de Arquivos do cPanel, envie o `hostgator.zip` para o `public_html` e extraia ali. O `.htaccess` leva `/onde-ir` e `/carteira` para o React e força HTTPS.
4. No Google Cloud Console, adicione o endereço do site em "Origens JavaScript autorizadas".

O Safari e o modo anônimo de alguns navegadores bloqueiam cookies de outro domínio. Para o login funcionar em todos, use a API num subdomínio do mesmo domínio do site: crie `api.seudominio.com.br` como domínio personalizado no Render, com um `CNAME` na Zona DNS da HostGator. Aí `VITE_API_URL` passa a ser `https://api.seudominio.com.br`.

