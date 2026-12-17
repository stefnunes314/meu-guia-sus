/**
 * API simulada para desenvolver e demonstrar o front sem o back-end.
 * Ativada com VITE_USE_MOCK=true. Segue o contrato de apps/api (design.md).
 * As unidades vêm de dados reais do CNES (São Gonçalo/RJ); casos, perfis e mensagens são fictícios.
 */
import facilitiesSeed from "./mockFacilities.json";
import type {
  Author, CaseItem, CaseStatus, ChatMessage, Facility, FacilityStatusValue, FacilityType,
  Priority, Profile, Right, TimelineEntry, Wallet, WalletItem,
} from "./types";

const CENTER = { lat: -22.888806, lng: -42.988861 };
const rank: Record<Priority, number> = { VERMELHO: 0, AMARELO: 1, VERDE: 2 };

const PROFILES: Profile[] = [
  { id: "p-ana", name: "Ana (você)", relation: "TITULAR", ageGroup: "Adulta", neighborhood: "Rio do Ouro", cep: "24753-000" },
  { id: "p-lucia", name: "Dona Lúcia", relation: "DEPENDENTE", bond: "Mãe", ageGroup: "Idosa (78 anos)", neighborhood: "Rio do Ouro", cep: "24753-000" },
  { id: "p-carlos", name: "Carlos", relation: "DEPENDENTE", bond: "Irmão", ageGroup: "Adulto (51 anos)", neighborhood: "Rio do Ouro", cep: "24753-000" },
];

const RIGHTS: Right[] = [
  { id: "r-ubs", title: "Atendimento na UBS", summary: "Consultas, curativos, vacinas e acompanhamento perto de casa.", forWhat: "É a porta de entrada do SUS para a maioria dos cuidados do dia a dia.", commonRequests: ["Documento com foto", "Cartão SUS, se tiver", "Comprovante de endereço"], askTopic: "Quero saber como ser atendido na UBS do meu bairro.", need: "UBS" },
  { id: "r-cronico", title: "Acompanhamento de condições crônicas", summary: "Cuidado contínuo para quem tem pressão alta, diabetes e outras condições de longa duração.", forWhat: "Ajuda a manter consultas, exames e receitas em dia.", commonRequests: ["Receitas e exames anteriores", "Lista dos remédios em uso"], askTopic: "Como faço para renovar a receita de uso contínuo pelo SUS?", need: "UBS" },
  { id: "r-caps", title: "Saúde mental e CAPS", summary: "Cuidado para sofrimento mental e uso de álcool e outras drogas, sem custo.", forWhat: "Atendimento com equipe multiprofissional, com acolhimento.", commonRequests: ["Documento com foto", "Encaminhamento da UBS (em alguns casos)"], askTopic: "Quero entender como funciona o atendimento no CAPS.", need: "CAPS" },
  { id: "r-vacina", title: "Vacinação", summary: "Vacinas do calendário para crianças, adultos e idosos, de graça.", forWhat: "Protege você e sua família de doenças evitáveis.", commonRequests: ["Caderneta de vacinação", "Documento com foto"], askTopic: "Quais vacinas meu filho e minha mãe precisam tomar?", need: "VACINAS_REMEDIOS" },
  { id: "r-farmacia", title: "Farmácia e insumos", summary: "Remédios e insumos disponíveis no SUS, conforme a lista da rede.", forWhat: "Retirada de medicamentos com receita da rede pública.", commonRequests: ["Receita atualizada", "Documento com foto", "Cartão SUS"], askTopic: "Onde posso retirar remédios pelo SUS?", need: "VACINAS_REMEDIOS" },
  { id: "r-prev", title: "Programas preventivos", summary: "Ações de prevenção, como pré-natal, planejamento familiar e controle de pressão.", forWhat: "Cuida da saúde antes de a pessoa ficar doente.", commonRequests: ["Documento com foto", "Cartão da gestante, se for o caso"], askTopic: "Quais programas de prevenção existem no SUS?", need: "UBS" },
];

interface State {
  messages: Record<string, ChatMessage[]>;
  cases: CaseItem[];
  items: Record<string, { cond: WalletItem[]; med: WalletItem[] }>;
  status: Record<string, { status: FacilityStatusValue; note: string; at: string }>;
}

let seq = 1;
const uid = (p: string) => `${p}-${Date.now().toString(36)}-${seq++}`;
const now = () => new Date().toISOString();
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

function msg(profileId: string, author: Author, text: string, extra: Partial<ChatMessage> = {}): ChatMessage {
  return { id: uid("m"), profileId, author, text, createdAt: now(), ...extra };
}

function seedState(): State {
  const s: State = { messages: {}, cases: [], items: {}, status: {} };
  for (const p of PROFILES) {
    s.messages[p.id] = [
      msg(p.id, "AGENTE", "Oi! Eu sou a agente comunitária digital. Posso ajudar a achar unidades do SUS, organizar cuidados e tirar dúvidas. Como posso ajudar hoje?", { createdAt: ago(60) }),
    ];
    s.items[p.id] = { cond: [], med: [] };
  }
  s.items["p-lucia"].cond.push({ id: "c1", label: "Pressão alta (relato da família)", lastReportedAt: ago(2880) });
  s.items["p-lucia"].med.push({ id: "m1", label: "Remédio de pressão (nome conforme receita)", lastReportedAt: ago(2880) });
  s.cases.push({
    id: "case-seed-1", profileId: "p-lucia", profileName: "Dona Lúcia", relation: "DEPENDENTE", priority: "AMARELO",
    status: "ABERTO", summary: "Remédio de uso contínuo acabando, sem receita atualizada.", neighborhood: "Rio do Ouro",
    lat: -22.8905, lng: -42.9871, createdAt: ago(180),
  });
  for (const f of facilitiesSeed) s.status[f.id] = { status: "SEM_INFO", note: "", at: "" };
  const polo = "cnes-2297256";
  if (s.status[polo]) s.status[polo] = { status: "DISPONIVEL", note: "Vacinação até 16h.", at: ago(90) };
  return s;
}

const KEY = "cuidasus:mock-state";
function loadState(): State {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as State;
  } catch { /* usa o estado inicial */ }
  return seedState();
}
function persist() {
  try {
    // URLs de blob não sobrevivem ao recarregar a página.
    const copy: State = JSON.parse(JSON.stringify(state), (k, v) => (k === "mediaUrl" && typeof v === "string" && v.startsWith("blob:") ? null : v));
    sessionStorage.setItem(KEY, JSON.stringify(copy));
  } catch { /* ignora */ }
}

const state = loadState();

// ---------- classificação simplificada (a real fica no back-end) ----------
const norm = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const RED = /dor (forte )?(no|do) peito|falta de ar|nao consigo respirar|desmai|fala enrolada|boca torta|perda de forca|convuls|sangramento (grave|intenso)|muito sangue/;
const YEL = /acabou (o )?(remedio|medicamento)|sem remedio|receita (vencida|venceu)|piorou|nao melhorou|parei de tomar/;

function classify(text: string): Priority {
  const t = norm(text);
  if (RED.test(t) && !/(sem|nao tenho|nao sinto) (dor no peito|falta de ar)/.test(t)) return "VERMELHO";
  if (YEL.test(t)) return "AMARELO";
  return "VERDE";
}

const RED_BLOCK = "⚠️ Isso pode ser uma emergência. Procure agora uma UPA ou pronto-socorro, ou ligue para o SAMU no 192. Não espere melhorar em casa.";

function agentReply(p: Priority, text: string, hasImage: boolean, hasAudio: boolean): string {
  if (p === "VERMELHO") return `${RED_BLOCK}\n\nA UPA 24h São Gonçalo I fica a cerca de 6 km do seu bairro.`;
  if (hasImage) return "Recebi a imagem e anotei como lembrete na Carteira Viva. Confira sempre com a receita original ou com um profissional de saúde ou farmacêutico da rede.";
  if (hasAudio) return "Recebi seu áudio. Pode me contar em texto também, se preferir? Assim consigo organizar melhor.";
  if (p === "AMARELO") return "Entendi, isso merece atenção. O melhor é procurar a UBS mais próxima para avaliação e para atualizar a receita. Anotei na Carteira Viva e avisei a equipe do território.";
  if (/vacina/.test(norm(text))) return "A vacinação do calendário é gratuita nas UBS. Perto do Rio do Ouro, o Polo Sanitário Dr. Augusto Senna é uma opção. Leve a caderneta e um documento com foto. Veja a lista na aba Onde Ir & SUS.";
  if (/sinais de alerta/.test(norm(text))) return "Procure uma UPA ou ligue 192 (SAMU) se houver dor no peito, falta de ar forte, desmaio, dificuldade para falar, perda de força de um lado do corpo ou sangramento grave. Não espere melhorar em casa.";
  if (/remedio|receita/.test(norm(text))) return "Posso ajudar a organizar o que você usa e a achar onde renovar a receita pelo SUS. Eu não indico remédio nem dose. Quer me contar o que está faltando?";
  if (/ubs|unidade|perto|onde/.test(norm(text))) return "Perto do Rio do Ouro tem o Polo Sanitário Dr. Augusto Senna. Veja a lista completa na aba Onde Ir & SUS.";
  return "Entendi! Posso ajudar a achar uma unidade, explicar um programa do SUS ou anotar o que você me contou. Eu não faço diagnóstico nem indico remédio ou dose.";
}

function extract(profileId: string, text: string, fromImage: boolean) {
  const t = norm(text);
  const it = state.items[profileId];
  const add = (list: WalletItem[], label: string) => {
    const found = list.find((x) => x.label === label);
    if (found) found.lastReportedAt = now();
    else list.push({ id: uid("i"), label, lastReportedAt: now(), fromImage });
  };
  if (/pressao/.test(t)) add(it.cond, "Pressão (relato)");
  if (/dor no peito/.test(t)) add(it.cond, "Dor no peito (relato)");
  if (/falta de ar/.test(t)) add(it.cond, "Falta de ar (relato)");
  if (/tontura/.test(t)) add(it.cond, "Tontura (relato)");
  if (/remedio|medicamento|insulina|receita/.test(t) || fromImage) add(it.med, fromImage ? "Receita enviada por foto" : "Remédio citado na conversa");
}

function upsertCase(profileId: string, priority: Priority, summary: string) {
  if (priority === "VERDE") return;
  const p = PROFILES.find((x) => x.id === profileId)!;
  const open = state.cases.find((c) => c.profileId === profileId && c.priority === priority && c.status !== "RESOLVIDO");
  if (open) { open.summary = summary; open.createdAt = now(); return; }
  state.cases.push({
    id: uid("case"), profileId, profileName: p.name.replace(" (você)", ""), relation: p.relation, priority, status: "ABERTO",
    summary, neighborhood: p.neighborhood, lat: CENTER.lat + (Math.random() - 0.5) * 0.01, lng: CENTER.lng + (Math.random() - 0.5) * 0.01,
    createdAt: now(),
  });
}

// ---------- unidades ----------
const hav = (a: number, b: number, c: number, d: number) => {
  const p = Math.PI / 180;
  const x = Math.sin(((c - a) * p) / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin(((d - b) * p) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(x));
};

function toFacility(f: (typeof facilitiesSeed)[number]): Facility {
  const st = state.status[f.id];
  return {
    ...f, type: f.type as FacilityType, distanceKm: Math.round(hav(CENTER.lat, CENTER.lng, f.lat, f.lng) * 10) / 10,
    status: st?.status ?? "SEM_INFO", note: st?.note || null, statusUpdatedAt: st?.at || null,
  };
}

function searchFacilities(q: URLSearchParams) {
  const tipo = q.get("tipo") ?? "";
  const cep = (q.get("cep") ?? "").replace(/\D/g, "");
  const bairro = norm(q.get("bairro") ?? "");
  const types: Record<string, FacilityType[]> = {
    UBS: ["UBS"], UPA: ["UPA", "HOSPITAL"], CAPS: ["CAPS"], VACINAS_REMEDIOS: ["UBS", "FARMACIA"],
  };
  let list = facilitiesSeed.map(toFacility).filter((f) => !tipo || types[tipo]?.includes(f.type));
  let notice: string | null = null;
  if (cep || bairro) {
    const exact = list.some((f) => (cep && (f.cep ?? "").startsWith(cep.slice(0, 5))) || (bairro && norm(f.neighborhood).includes(bairro)));
    if (!exact) notice = "Não achei unidade exatamente nesse CEP ou bairro. Mostrando as mais próximas da região. Tente outro CEP ou o nome de um bairro vizinho.";
  }
  list.sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
  return { center: CENTER, facilities: list, notice };
}

// ---------- carteira ----------
function buildWallet(id: string): Wallet {
  const profile = PROFILES.find((p) => p.id === id)!;
  const timeline: TimelineEntry[] = [];
  for (const m of state.messages[id]) {
    if (m.author === "AGENTE") continue;
    const kind = m.author === "CIDADAO" ? "CONVERSA" : m.author;
    timeline.push({ id: m.id, kind, text: m.text, priority: m.priority, createdAt: m.createdAt });
  }
  const alerts = state.cases.filter((c) => c.profileId === id && c.status !== "RESOLVIDO");
  for (const c of alerts) timeline.push({ id: `a-${c.id}`, kind: "ALERTA", text: c.summary, priority: c.priority, createdAt: c.createdAt });
  timeline.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    profile,
    activeAlerts: alerts.map((c) => ({ id: c.id, priority: c.priority, summary: c.summary })),
    conditions: state.items[id].cond, medications: state.items[id].med, timeline,
  };
}

// ---------- roteador ----------
const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const ok = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function handle(url: URL, init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? "GET").toUpperCase();
  const path = url.pathname;
  const q = url.searchParams;
  const body = typeof init?.body === "string" ? JSON.parse(init.body) : null;
  let m: RegExpMatchArray | null;

  if (path === "/api/profiles") return ok({ profiles: PROFILES });

  if (path === "/api/chat/messages" && method === "GET") {
    return ok({ messages: state.messages[q.get("profileId") ?? ""] ?? [] });
  }

  if (path === "/api/chat/messages" && method === "POST") {
    const form = init!.body as FormData;
    const profileId = String(form.get("profileId"));
    const cid = String(form.get("clientMessageId"));
    const text = String(form.get("text") ?? "").trim();
    const image = form.get("image") as File | null;
    const audio = form.get("audio") as Blob | null;
    if (!state.messages[profileId]) return ok({ error: "Perfil não encontrado." }, 404);
    if (!text && !image && !audio) return ok({ error: "Escreva uma mensagem ou anexe algo." }, 400);
    const existing = state.messages[profileId].find((x) => x.clientMessageId === cid);
    if (existing) { // idempotência
      const i = state.messages[profileId].indexOf(existing);
      return ok({ messages: state.messages[profileId].slice(i, i + 2) });
    }
    await delay(900);
    const priority = classify(text);
    const mine = msg(profileId, "CIDADAO", text || (image ? "📷 Imagem enviada" : "🎤 Áudio enviado"), {
      clientMessageId: cid, priority,
      mediaType: image ? "IMAGE" : audio ? "AUDIO" : null,
      mediaUrl: image ? URL.createObjectURL(image) : audio ? URL.createObjectURL(audio) : null,
    });
    const reply = msg(profileId, "AGENTE", agentReply(priority, text, !!image, !!audio), { priority });
    reply.createdAt = new Date(Date.now() + 1).toISOString();
    state.messages[profileId].push(mine, reply);
    extract(profileId, text, !!image);
    upsertCase(profileId, priority, priority === "VERMELHO" ? "Relato com sinal de alerta grave. Orientado UPA/SAMU 192." : "Relato de piora ou falta de medicação. Precisa de acompanhamento.");
    return ok({ messages: [mine, reply] });
  }

  if (path === "/api/chat/checkin" && method === "POST") {
    const text = body.type === "CRONICO"
      ? "Oi! Passando para saber como você está com o remédio de uso contínuo. Tem tomado direitinho? Algo mudou desde a última vez?"
      : "Oi! Faz alguns dias da sua consulta. Como você está seguindo as orientações? Sentiu alguma piora?";
    const message = msg(body.profileId, "CHECKIN", text);
    state.messages[body.profileId].push(message);
    return ok({ message });
  }

  if (path === "/api/facilities") return ok(searchFacilities(q));
  if (path === "/api/rights") return ok({ rights: RIGHTS });

  if ((m = path.match(/^\/api\/wallet\/(.+)$/))) {
    const id = decodeURIComponent(m[1]);
    return PROFILES.some((p) => p.id === id) ? ok(buildWallet(id)) : ok({ error: "Perfil não encontrado." }, 404);
  }

  if (path === "/api/team/cases" && method === "GET") {
    const pr = q.get("priority"); const st = q.get("status");
    const counts: Record<Priority, number> = { VERMELHO: 0, AMARELO: 0, VERDE: 0 };
    for (const c of state.cases) if (c.status !== "RESOLVIDO") counts[c.priority]++;
    const cases = state.cases
      .filter((c) => (!pr || c.priority === pr) && (!st || c.status === st))
      .sort((a, b) => rank[a.priority] - rank[b.priority] || b.createdAt.localeCompare(a.createdAt));
    return ok({ cases, counts });
  }

  if ((m = path.match(/^\/api\/team\/cases\/([^/]+)\/reply$/)) && method === "POST") {
    const c = state.cases.find((x) => x.id === m![1]);
    if (!c) return ok({ error: "Caso não encontrado." }, 404);
    state.messages[c.profileId].push(msg(c.profileId, "EQUIPE", body.text));
    if (c.status === "ABERTO") c.status = "EM_ACOMPANHAMENTO";
    return ok({ ok: true });
  }

  if ((m = path.match(/^\/api\/team\/cases\/([^/]+)$/)) && method === "PATCH") {
    const c = state.cases.find((x) => x.id === m![1]);
    if (!c) return ok({ error: "Caso não encontrado." }, 404);
    c.status = body.status as CaseStatus;
    return ok({ ok: true });
  }

  if ((m = path.match(/^\/api\/team\/facilities\/([^/]+)\/status$/)) && method === "PATCH") {
    if (!state.status[m[1]]) return ok({ error: "Unidade não encontrada." }, 404);
    state.status[m[1]] = { status: body.status, note: body.note ?? "", at: now() };
    return ok({ ok: true });
  }

  if (path === "/api/team/campaigns" && method === "POST") {
    const target = norm(body.targetNeighborhood ?? "");
    let delivered = 0;
    for (const p of PROFILES) {
      if (target && !norm(p.neighborhood).includes(target)) continue;
      state.messages[p.id].push(msg(p.id, "CAMPANHA", `${body.theme}: ${body.message}`));
      delivered++;
    }
    return ok({ delivered });
  }

  return ok({ error: "Rota não encontrada." }, 404);
}

export function installMock() {
  const real = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, window.location.origin);
    if (!url.pathname.startsWith("/api/")) return real(input, init);
    await delay();
    const res = await handle(url, init);
    if ((init?.method ?? "GET").toUpperCase() !== "GET") persist();
    return res;
  };
  console.info("[mock] API simulada ativa (VITE_USE_MOCK=true)");
}
