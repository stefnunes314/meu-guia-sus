# Documento de Design

## 1. Decisões de arquitetura

| Decisão | Escolha | Motivo |
|---|---|---|
| Front-end | React + TypeScript, build com Vite, React Router | SPA com 4 áreas e estado compartilhado |
| Back-end | Node.js + TypeScript com Express | API REST simples, bom suporte a upload (multer) |
| Estrutura | Monorepo com `apps/web` e `apps/api` (npm workspaces) | Um repositório público, um README |
| Banco | SQLite via Prisma | Reset e replicação triviais. Trocável por Postgres |
| IA | Gemini API (`@google/genai`) com `responseSchema` (JSON) | Extração estruturada exigida pela spec |
| Validação | Zod | Valida o JSON do modelo e os corpos das requisições |
| Mapa | Leaflet (`react-leaflet`) + OpenStreetMap | Sem chave de API |
| Sincronização | Polling (3 a 5 s) com TanStack Query | Mais simples que WebSocket, suficiente para a demonstração |
| Mídia | Arquivos em disco local (`uploads/`) com limite de tamanho | Simplicidade. Em produção, usar object storage |
| Testes | Vitest (api e web) | Cobre classificador e guardrails |

Deploy: em produção, o Express serve o build estático do React e a API no mesmo serviço (sem CORS). Host sugerido: Render ou Railway com volume persistente para SQLite e `uploads/`. Em desenvolvimento, o Vite roda separado com proxy para `/api`.

## 2. Visão geral

```
apps/web (React + Vite)
 ├─ /chat       ─┐
 ├─ /onde-ir     ├─ fetch + polling ─► apps/api (Express, /api/*)
 ├─ /carteira    │                       ├─ MessageService (orquestra)
 └─ /painel     ─┘                       │    ├─ GeminiClient (extração + resposta)
                                          │    ├─ RiskClassifier (regras determinísticas)
                                          │    ├─ SafetyFilter (guardrails pós-geração)
                                          │    └─ ProfileUpdater (Carteira Viva)
                                          ├─ FacilityService (CNES, ViaCEP, status)
                                          └─ TeamService (casos, orientação, campanha)
                                        Prisma ─► SQLite
Scripts (apps/api/scripts): seed-cnes, seed-demo, reset
```

Estrutura de pastas:

```
apps/
  api/
    src/{routes,services,domain,lib,middleware}
    prisma/schema.prisma
    scripts/
    uploads/            (ignorado no Git)
  web/
    src/{pages,components,hooks,api,context}
```

`domain/` contém `RiskClassifier` e `SafetyFilter` como funções puras, sem dependência de Express ou Prisma, para facilitar os testes.

## 3. Fluxo principal de mensagem

1. Cliente gera `clientMessageId` e envia `POST /api/chat/messages` (multipart se houver mídia).
2. Backend verifica idempotência pelo par (`profileId`, `clientMessageId`). Se já existir, devolve o resultado salvo.
3. Valida mídia (MIME, tamanho) e grava a mensagem do cidadão.
4. Chama o Gemini com prompt de sistema (guardrails) e `responseSchema`, com timeout de 8 s.
5. `RiskClassifier` roda as regras sobre o texto (e sobre a transcrição do áudio, se houver) e combina com a saída do modelo: `final = max(regras, modelo)`.
6. `SafetyFilter` valida a resposta. Se violar, usa o texto seguro padrão. Se Vermelho, injeta o bloco fixo UPA/SAMU 192.
7. Grava a mensagem do Agente, cria ou atualiza o Caso (Amarelo e Vermelho; Verde vira evento de rotina) e atualiza a Carteira.
8. Responde ao cliente. O painel enxerga o novo caso no próximo polling.

Em caso de falha do Gemini: o passo 4 é pulado, o classificador usa só as regras e a resposta é o fallback acolhedor.

## 4. Modelo de dados (Prisma, resumo)

- **Contact** (`id`, `displayName`)
- **Profile** (`id`, `contactId`, `name`, `relation` [TITULAR|DEPENDENTE], `ageGroup`, `neighborhood`, `cep`)
- **Message** (`id`, `profileId`, `clientMessageId`, `author` [CIDADAO|AGENTE|CHECKIN|EQUIPE|CAMPANHA], `text`, `mediaType?`, `mediaPath?`, `priority?`, `createdAt`). Índice único (`profileId`, `clientMessageId`).
- **Case** (`id`, `profileId`, `priority` [VERMELHO|AMARELO|VERDE], `status` [ABERTO|EM_ACOMPANHAMENTO|RESOLVIDO], `summary`, `neighborhood`, `lat?`, `lng?`, `sourceMessageId`, `createdAt`, `updatedAt`)
- **HealthRecordItem** (`id`, `profileId`, `kind` [CONDICAO_SINTOMA|MEDICAMENTO_CUIDADO], `label`, `lastReportedAt`, `fromImage` bool)
- **Facility** (`id`, `cnesCode`, `name`, `type`, `address`, `neighborhood`, `city`, `lat`, `lng`)
- **FacilityStatus** (`facilityId`, `status` [DISPONIVEL|ATENCAO|SEM_INFO], `note`, `updatedAt`)
- **Campaign** (`id`, `theme`, `message`, `targetNeighborhood?`, `createdAt`)
- **GeocodeCache** (`query`, `lat`, `lng`, `updatedAt`)

## 5. Contratos de API

| Método e rota | Função |
|---|---|
| `GET /api/profiles?contactId=` | Lista perfis do contato |
| `GET /api/chat/messages?profileId=&since=` | Polling de mensagens |
| `POST /api/chat/messages` | Envia mensagem (idempotente) |
| `POST /api/chat/checkin` | Dispara check-in simulado |
| `GET /api/facilities?cep=&bairro=&tipo=` | Busca de unidades com distância e status |
| `GET /api/rights` | Vitrine de direitos (conteúdo estático) |
| `GET /api/wallet/:profileId` | Resumo da Carteira Viva |
| `GET /api/team/cases?priority=&status=` | Fila ordenada |
| `PATCH /api/team/cases/:id` | Atualiza status |
| `POST /api/team/cases/:id/reply` | Orientação ativa para o chat |
| `PATCH /api/team/facilities/:id/status` | Atualiza status e observação |
| `POST /api/team/campaigns` | Dispara campanha |
| `POST /api/demo/reset` | Reset (somente com `DEMO_MODE=true`) |

Ordenação da fila (determinística): `ORDER BY priorityRank ASC, createdAt DESC`, com Vermelho=0, Amarelo=1, Verde=2.

Middlewares: `helmet`, limite de tamanho de corpo, rate limit nas rotas de chat, tratador de erros central que devolve mensagens amigáveis sem stack trace.

## 6. Schema da extração do Gemini

```json
{
  "reply": "string",
  "priority": "VERMELHO|AMARELO|VERDE",
  "summary": "string (motivo curto para a equipe)",
  "symptoms": ["string"],
  "medications": ["string"],
  "suggestedServiceType": "UBS|UPA|CAPS|VACINA|FARMACIA|SAMU|NENHUM",
  "isPrescriptionImage": "boolean"
}
```

O backend valida o JSON com Zod. Se a validação falhar, trata como falha do modelo.

## 7. Classificador determinístico

- Normaliza o texto (minúsculas, sem acentos, sem pontuação).
- Padrões Vermelho: dor no peito, aperto no peito, falta de ar, nao consigo respirar, desmaiou/desmaio, perdeu a fala/fala enrolada, boca torta, perda de forca, formigamento de um lado, sangramento grave/muito sangue, convulsao, crise grave e variações.
- Padrões Amarelo: acabou o remedio, sem remedio, receita vencida, piorou, nao melhorou, pressao alta (com falta de medicação ou piora).
- Padrão de negação (ex.: "sem dor no peito") reduz falso positivo. Em caso de dúvida, prefere-se o nível mais alto (segurança primeiro).
- Resultado: `max(regras, modelo)`.

## 8. Guardrails

- **Prompt de sistema:** proíbe diagnóstico e prescrição, exige linguagem simples, exige encaminhamento.
- **SafetyFilter (pós-geração):** padrões como "você tem [doença]", "tome", "aumente a dose", "pare de tomar". Em caso de match, substitui por resposta segura.
- **Bloco Vermelho fixo:** texto estático com UPA/Pronto-Socorro e SAMU 192, inserido pelo backend, independente do modelo.
- **Imagem de receita:** o resultado vai para a Carteira como `fromImage=true` com selo de conferência.

## 9. Frontend

- Layout com navegação superior (4 áreas) e estado compartilhado (contato e perfil ativo) via Context API, persistido em `localStorage`.
- Dados do servidor com TanStack Query (polling via `refetchInterval`).
- Chat: lista com auto-scroll, estados `sending`, `error` e `retry` reutilizando o mesmo `clientMessageId`.
- Áudio: `MediaRecorder` (webm/ogg) com fallback para anexar arquivo.
- Painel: mapa Leaflet centrado em Rio do Ouro, filtros, fila e modais. Polling a cada 5 s.
- Acessibilidade: `aria-label`, foco gerenciado em modais, fonte base de 16 px ou mais.

## 10. Dados territoriais (Rio do Ouro, São Gonçalo/RJ)

- Região padrão: município de São Gonçalo (IBGE 3304904), com foco no bairro Rio do Ouro. Configurável por `REGION_IBGE_CODE`, `REGION_NEIGHBORHOOD` e `REGION_CENTER_LAT/LNG`.
- Script `seed-cnes` importa os estabelecimentos do município a partir dos dados abertos do CNES, filtrando tipos relevantes (UBS, UPA, CAPS, farmácia, vigilância). O município inteiro entra no banco, e a busca ordena por distância a partir de Rio do Ouro, porque o bairro pode ter poucas unidades.
- Geocodificação com cache em `GeocodeCache`. A busca por CEP usa ViaCEP e depois geocodificação do endereço, e a distância é calculada por Haversine.
- **Fonte validada:** API de dados abertos do Ministério da Saúde, `https://apidadosabertos.saude.gov.br/cnes/estabelecimentos?codigo_municipio=330490&limit=20&offset=N`. Paginação de 20 itens por página (cerca de 75 requisições para o município). Os registros trazem latitude e longitude, CEP, bairro, tipo de unidade e natureza jurídica.
- **Ponto de referência:** Polo Sanitário Rio do Ouro Dr. Augusto Senna (CNES 2297256, CEP 24753-000, -22.888806, -42.988861). É a única unidade pública ativa do CNES no bairro.
- **Unidades próximas (distância em linha reta do ponto de referência):** USF Hiparco Ferreira (Engenho do Roçado, 0,8 km), USF Vereador Josias Muniz (Arsenal, 2,1 km), USF Ipiíba (2,4 km), UPA 24h São Gonçalo I e Hospital Estadual Alberto Torres (Colubandê, 6,3 km), UPA Pacheco (7,4 km), CAPS Infanto Juvenil Zé Garoto (8,5 km) e Núcleo de Assistência Farmacêutica (Centro, 9,3 km).
- **Filtros de qualidade do seed:** descartar registros com `codigo_motivo_desabilitacao_estabelecimento` preenchido (cerca de 60% dos 1.485 registros do município estão desabilitados), sem coordenadas e fora da caixa delimitadora do município (há registros com coordenadas a 68 km e 112 km). Os dois outros registros de "Rio do Ouro" ativos são clínicas privadas com coordenadas apontando para o Centro, então ficam fora dos resultados públicos.
- **Tipos de unidade (`codigo_tipo_unidade`) usados no mapeamento:** 1 e 2 = UBS/USF, 73 = UPA/pronto atendimento, 5 = hospital geral, 70 = CAPS, 43 = farmácia/assistência farmacêutica.

## 11. Tratamento de erros

| Falha | Comportamento |
|---|---|
| Gemini indisponível ou timeout | Regras determinísticas e mensagem de fallback |
| JSON do modelo inválido | Mesmo que acima |
| Mídia inválida ou grande demais | Resposta 4xx com mensagem amigável no chat |
| ViaCEP fora do ar | Busca por bairro e cache, com aviso na tela |
| Duplicata de `clientMessageId` | Retorna o resultado original |

## 12. Estratégia de testes

- **Unitários:** `RiskClassifier` (tabela de frases por nível, negações), `SafetyFilter`, ordenação da fila, Haversine.
- **Integração (supertest):** fluxo de mensagem com Gemini mockado (urgência, amarelo, verde, falha), idempotência, reset.
- **E2E manual (roteiro no README):** os cenários de Ana, Carlos e urgência.

## 13. Riscos e perguntas em aberto

1. ~~Fonte dos dados do CNES~~ Validada (seção 10).
2. Rio do Ouro tem uma única unidade pública ativa, então a busca por proximidade (R5.3) é o caminho principal da demonstração. A UPA mais próxima fica a 6,3 km.
3. O CNES pode estar desatualizado (a USF Comunidade da Linha, do bairro, aparece como desabilitada). A equipe corrige isso na prática pelo status operacional da unidade.
3. Transcrição de áudio: usar o suporte multimodal do Gemini (áudio como entrada) para evitar serviço extra. Validar limites do modelo escolhido.
4. Host de deploy com disco persistente ou migração para Postgres.
5. Cota e custo da chave Gemini durante a demonstração.
