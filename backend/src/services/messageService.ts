import { Prisma, type Message, type PrismaClient, type Profile } from "@prisma/client";
import { classifyByRules, combinePriority, type RedCategory } from "../domain/riskClassifier.js";
import { applySafety } from "../domain/safetyFilter.js";
import { withNearest, type NearbyUnit } from "../domain/locator.js";
import { inferNeed, resolveNeed } from "../domain/serviceNeed.js";
import { nearestUnits } from "./facilityService.js";
import type { Geocoder } from "./geocoder.js";
import { FALLBACK_REPLY, LOCATOR_LEAD, YELLOW_FALLBACK } from "../domain/messages.js";
import { priorityRank, type Priority } from "../domain/types.js";
import type { AgentModel, ModelOutput } from "../lib/model.js";
import { assertUuid } from "../lib/ids.js";
import { HttpError } from "../lib/httpError.js";

export interface ChatMessageDto {
  id: string;
  profileId: string;
  clientMessageId: string | null;
  author: string;
  text: string;
  priority: string | null;
  /** Tipo de unidade indicado na resposta; o front mostra o botão "ver no mapa". */
  serviceType: string | null;
  createdAt: string;
}

export const toDto = (m: Message): ChatMessageDto => ({
  id: m.id,
  profileId: m.profileId,
  clientMessageId: m.clientMessageId,
  author: m.author,
  text: m.text,
  priority: m.priority,
  serviceType: m.serviceType,
  createdAt: m.createdAt.toISOString(),
});

export interface MessageInput {
  profileId: string;
  clientMessageId: string;
  text: string;
}

export interface Deps {
  prisma: PrismaClient;
  model: AgentModel;
  /** Localiza o CEP do perfil para indicar as unidades mais próximas. Sem ele, usa o bairro. */
  geocoder?: Geocoder;
  log?: (event: string, data?: Record<string, unknown>) => void;
}

const HISTORY_LIMIT = 6;
const REPLY_SUFFIX = ":reply";
/** Se uma mensagem ficou sem resposta por mais tempo que isso, a nova tentativa a reprocessa. */
const STALE_MS = 30_000;

const DEFAULT_SUMMARY: Record<Priority, string> = {
  VERMELHO: "Relato com sinal de alerta grave. Orientado UPA/SAMU 192.",
  AMARELO: "Relato de piora ou falta de medicação. Precisa de acompanhamento.",
  VERDE: "Relato de rotina.",
};

const cleanLabel = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 80);

function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

export async function handleMessage(deps: Deps, input: MessageInput): Promise<{ messages: ChatMessageDto[] }> {
  const { prisma } = deps;
  assertUuid(input.profileId, "Perfil não encontrado.");
  const profile = await prisma.profile.findUnique({ where: { id: input.profileId } });
  if (!profile) throw new HttpError(404, "Perfil não encontrado.");

  const text = input.text.trim();
  if (!text) throw new HttpError(400, "Escreva uma mensagem.");

  // 1) Registrar a mensagem do cidadão. A restrição única (perfil + clientMessageId) é a trava de idempotência.
  let citizen: Message;
  try {
    citizen = await prisma.message.create({
      data: {
        profileId: profile.id,
        clientMessageId: input.clientMessageId,
        author: "CIDADAO",
        text,
      },
    });
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    return resolveDuplicate(deps, profile, input, text);
  }

  return processMessage(deps, profile, citizen, input, text);
}

/** Repetição do mesmo clientMessageId: devolve o que já existe, sem criar nada novo. */
async function resolveDuplicate(deps: Deps, profile: Profile, input: MessageInput, text: string) {
  const { prisma } = deps;
  const existing = await prisma.message.findUnique({
    where: { profileId_clientMessageId: { profileId: profile.id, clientMessageId: input.clientMessageId } },
  });
  if (!existing) throw new HttpError(409, "Não consegui confirmar o envio. Tente de novo.");
  const reply = await prisma.message.findUnique({
    where: { profileId_clientMessageId: { profileId: profile.id, clientMessageId: input.clientMessageId + REPLY_SUFFIX } },
  });
  if (reply) return { messages: [toDto(existing), toDto(reply)] };

  // Sem resposta ainda. Se é recente, outra requisição está processando: devolve só a mensagem (a resposta chega no polling).
  if (Date.now() - existing.createdAt.getTime() < STALE_MS) return { messages: [toDto(existing)] };
  // Ficou órfã (falha no meio do processamento): reprocessa.
  return processMessage(deps, profile, existing, input, text);
}

async function processMessage(deps: Deps, profile: Profile, citizen: Message, input: MessageInput, text: string) {
  const { prisma, model, log } = deps;

  // 2) Contexto recente (sem a mensagem atual).
  const recent = await prisma.message.findMany({
    where: { profileId: profile.id, id: { not: citizen.id }, createdAt: { lte: citizen.createdAt } },
    orderBy: { createdAt: "desc" },
    take: HISTORY_LIMIT,
  });
  const history = recent
    .reverse()
    .filter((m) => m.text)
    .map((m) => ({ from: m.author === "CIDADAO" ? ("cidadao" as const) : ("agente" as const), text: m.text.slice(0, 300) }));

  // 3) Unidades reais perto da pessoa. Vão para o modelo (que só pode indicar estas) e, depois, para a resposta.
  const rulesFirst = classifyByRules(text);
  const needBefore = inferNeed(rulesFirst.priority, text);
  const nearbyBefore: NearbyUnit[] | undefined = needBefore ? await nearestUnits(deps, profile, needBefore) : undefined;

  // 4) Modelo. Qualquer falha (rede, tempo, JSON inválido) cai nas regras determinísticas.
  let out: ModelOutput | null = null;
  try {
    out = await model.respond({
      text,
      history,
      profile: { relation: profile.relation, ageGroup: profile.ageGroup, neighborhood: profile.neighborhood },
      nearby: nearbyBefore,
    });
  } catch (e) {
    log?.("model_failed", { reason: e instanceof Error ? e.name : "unknown" });
  }

  // 5) Prioridade: regras sobre o texto e a do modelo; o nível mais alto vence.
  const rules = rulesFirst;
  const priority = combinePriority(rules.priority, out?.priority);
  const redCategory: RedCategory = rules.redCategory ?? "CLINICO";

  // 6) Qual unidade indicar. Vem dos dados reais (nunca do modelo) e acompanha sempre a orientação.
  const need = resolveNeed(priority, text, out?.suggestedServiceType);
  const units = !need ? [] : need === needBefore && nearbyBefore ? nearbyBefore : await nearestUnits(deps, profile, need);

  // 7) Resposta, sempre passando pelo filtro de segurança.
  let replyText: string;
  if (out) {
    replyText = applySafety(out.reply, priority, redCategory).text;
  } else if (priority === "VERMELHO") {
    replyText = applySafety("", priority, redCategory).text;
  } else if (priority === "AMARELO") {
    replyText = YELLOW_FALLBACK;
  } else {
    // IA fora do ar: se já sabemos qual unidade indicar, a resposta é só ela, sem mensagem de erro.
    replyText = need ? LOCATOR_LEAD : FALLBACK_REPLY;
  }
  replyText = withNearest(replyText, units, need);

  // 8) Persistir resposta, carteira e caso.
  const [, agent] = await prisma.$transaction([
    prisma.message.update({ where: { id: citizen.id }, data: { priority } }),
    prisma.message.create({
      data: {
        profileId: profile.id,
        clientMessageId: (input.clientMessageId) + REPLY_SUFFIX,
        author: "AGENTE",
        text: replyText,
        priority,
        serviceType: need,
        // A resposta vem logo depois da pergunta, mesmo que os relógios coincidam.
        createdAt: new Date(Math.max(Date.now(), citizen.createdAt.getTime() + 1)),
      },
    }),
  ]);

  await updateWallet(prisma, profile.id, out);
  await registerCase(prisma, profile, priority, out, citizen.id);

  log?.("message_processed", { priority, reasons: rules.reasons, usedModel: !!out });

  const fresh = await prisma.message.findUniqueOrThrow({ where: { id: citizen.id } });
  return { messages: [toDto(fresh), toDto(agent)] };
}

async function updateWallet(prisma: PrismaClient, profileId: string, out: ModelOutput | null) {
  if (!out) return;
  const entries: Array<{ kind: string; label: string }> = [
    ...out.symptoms.map((label) => ({ kind: "CONDICAO_SINTOMA", label: cleanLabel(label) })),
    ...out.medications.map((label) => ({ kind: "MEDICAMENTO_CUIDADO", label: cleanLabel(label) })),
  ].filter((e) => e.label.length > 0);

  for (const e of entries) {
    await prisma.healthRecordItem.upsert({
      where: { profileId_kind_label: { profileId, kind: e.kind, label: e.label } },
      create: { profileId, kind: e.kind, label: e.label },
      update: { lastReportedAt: new Date() },
    });
  }
}

async function registerCase(prisma: PrismaClient, profile: Profile, priority: Priority, out: ModelOutput | null, sourceMessageId: string) {
  if (priority === "VERDE") return;
  // Só usa o resumo do modelo se ele concordou com o nível final. Caso contrário, o resumo padrão evita contradição.
  const summary = out && out.priority === priority && out.summary ? out.summary : DEFAULT_SUMMARY[priority];

  const open = await prisma.case.findFirst({
    where: { profileId: profile.id, priority, status: { not: "RESOLVIDO" } },
    orderBy: { reportedAt: "desc" },
  });
  if (open) {
    // Mesmo perfil e mesmo nível ainda em aberto: atualiza o caso em vez de criar outro alerta idêntico.
    await prisma.case.update({ where: { id: open.id }, data: { summary, sourceMessageId, reportedAt: new Date() } });
    return;
  }
  await prisma.case.create({
    data: {
      profileId: profile.id,
      priority,
      priorityRank: priorityRank[priority],
      summary,
      neighborhood: profile.neighborhood,
      sourceMessageId,
    },
  });
}
