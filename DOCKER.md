# Rodando com Docker

A imagem é uma só: a API (Node + Express) já serve o front compilado. O banco é PostgreSQL (Supabase) e fica fora do contêiner. O contêiner não guarda dados: pode ser recriado à vontade.

## Subir

```bash
make env            # cria config/.env a partir do exemplo (se ainda não existir) e preencha as chaves
make docker-up      # constrói a imagem e sobe em segundo plano
```

Abra http://localhost:3001. Na subida o contêiner aplica as migrações. As unidades de saúde vêm do CNES: rode `make cnes-importar` na sua máquina, apontando para o mesmo banco (`config/.env`). Repita quando quiser atualizar.

Variáveis que o `config/.env` precisa ter para o Docker:

| Variável | Para quê |
|---|---|
| `SESSION_SECRET` | Assina o cookie de login. **Obrigatória**: sem ela o servidor não sobe. Gere com `openssl rand -hex 32`. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | O agente. Sem a chave, o chat responde só com as regras de segurança. |
| `GOOGLE_CLIENT_ID` e `VITE_GOOGLE_CLIENT_ID` | Login com Google. O segundo é embutido no front **durante o build**: mudou, rode `make docker-up` de novo. |
| `DATABASE_URL`, `DIRECT_URL` | Banco. `DATABASE_URL` pode usar o pooler (porta 6543); `DIRECT_URL` (session pooler, porta 5432) é usada nas migrações. Se faltar `DIRECT_URL`, vale a `DATABASE_URL`. |
| `COOKIE_SECURE` | `false` (padrão do compose) para testar em `http://localhost`. **Em produção, atrás de HTTPS, use `true`.** |
| `DEMO_MODE` | `true` liga `POST /api/demo/reset`, que apaga todos os dados. Deixe `false` em um servidor público. |

`NODE_ENV` e `PORT` já são definidos pelo compose. Não precisa mexer.

## Dia a dia

| Comando | O que faz |
|---|---|
| `make docker-up` | Constrói (se mudou algo) e sobe |
| `make docker-logs` | Acompanha os logs |
| `make docker-up-local` | Sobe a aplicação junto com um Postgres local (sem Supabase) |
| `make docker-down` | Para e remove o contêiner. **Os dados ficam** no banco |

Outra porta no seu computador: `HOST_PORT=8080 make docker-up`.

## Atualizar a versão

```bash
git pull
make docker-up       # reconstrói a imagem; as migrações novas rodam na subida
```

Se a migração falhar, o contêiner não sobe e a versão anterior continua no ar até você corrigir.

## Apagar tudo (cuidado)

Contas, perfis e conversas ficam no banco, não no contêiner. Para limpá-los use `POST /api/demo/reset` com `DEMO_MODE=true`. O backup do banco fica no painel do Supabase.

## Escalabilidade: o que o Docker resolve e o que não resolve

O Docker dá o mesmo ambiente em qualquer máquina, atualização por troca de imagem, healthcheck e reinício automático.
O banco já é Postgres e o contêiner não guarda arquivos, então dá para rodar várias cópias da API. Só falta um ajuste:
1. **Limite de requisições** fica na memória de cada processo. Para várias cópias, use Redis.

O gargalo real é o Gemini (cota e latência). Para dezenas ou centenas de pessoas, uma cópia só é suficiente.
## Publicar no Render

O `render.yaml` na raiz descreve o serviço: Docker, health check em `/api/health` e as variáveis.
No Render, use **New > Blueprint** e escolha o repositório. Preencha as variáveis pedidas (`DATABASE_URL`, `DIRECT_URL`,
`GEMINI_API_KEY`, `GOOGLE_CLIENT_ID` e `VITE_GOOGLE_CLIENT_ID`). O `SESSION_SECRET` é gerado sozinho.
Depois do primeiro deploy, adicione a URL `https://<serviço>.onrender.com` em "Origens JavaScript autorizadas" no Google Cloud Console.
