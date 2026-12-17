import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import type { CaseItem, CaseStatus, FacilityStatusValue, Priority } from "../api/types";
import { FacilityMap } from "../components/FacilityMap";
import { Card, CaseStatusBadge, Disclaimer, EmptyState, ErrorBox, PageTitle, PriorityBadge, Spinner, btnPrimary, btnSecondary, inputCls } from "../components/ui";
import { CASE_STATUS_LABEL, FACILITY_STATUS_LABEL, PRIORITY_LABEL, fmtDateTime } from "../lib";

const BORDER: Record<Priority, string> = {
  VERMELHO: "border-l-red-600", AMARELO: "border-l-amber-600", VERDE: "border-l-emerald-600",
};
const THEMES = [
  { theme: "Vacinação", message: "A UBS do seu bairro tem vacinas do calendário. Leve a caderneta e um documento com foto." },
  { theme: "Pressão alta e diabetes", message: "Quem tem pressão alta ou diabetes deve manter as consultas e a renovação da receita em dia. Procure a UBS." },
  { theme: "Dengue", message: "Elimine água parada em vasos, pneus e calhas. Febre com manchas ou muita dor: procure a UBS ou a UPA." },
  { theme: "Saúde mental", message: "Se você ou alguém da família está sofrendo, o CAPS acolhe sem custo. Você não está sozinho(a)." },
];

export default function TeamPanel() {
  const qc = useQueryClient();
  const [priority, setPriority] = useState<Priority | "">("");
  const [status, setStatus] = useState<CaseStatus | "">("");
  const [flash, setFlash] = useState<string | null>(null);
  const [replyFor, setReplyFor] = useState<CaseItem | null>(null);
  const [replyText, setReplyText] = useState("");
  const [busy, setBusy] = useState(false);

  const cases = useQuery({ queryKey: ["cases", priority, status], queryFn: () => api.cases({ priority, status }), refetchInterval: 5000 });
  const counts = useQuery({ queryKey: ["cases", "", ""], queryFn: () => api.cases({}), refetchInterval: 5000, select: (d) => d.counts });
  const facs = useQuery({ queryKey: ["facilities", "", ""], queryFn: () => api.facilities({}), refetchInterval: 5000 });

  const [unitId, setUnitId] = useState("");
  const [unitStatus, setUnitStatus] = useState<FacilityStatusValue>("SEM_INFO");
  const [unitNote, setUnitNote] = useState("");
  const [themeIdx, setThemeIdx] = useState(0);
  const [campMsg, setCampMsg] = useState(THEMES[0].message);
  const [target, setTarget] = useState("Rio do Ouro");

  const units = facs.data?.facilities ?? [];
  useEffect(() => { if (!unitId && units[0]) setUnitId(units[0].id); }, [units, unitId]);
  useEffect(() => {
    const u = units.find((x) => x.id === unitId);
    if (u) { setUnitStatus(u.status); setUnitNote(u.note ?? ""); }
    // só ao trocar de unidade, para não sobrescrever o que a equipe está digitando
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitId]);

  const say = (m: string) => { setFlash(m); setTimeout(() => setFlash(null), 4000); };
  async function run(fn: () => Promise<unknown>, okMsg: string) {
    setBusy(true);
    try { await fn(); say(okMsg); } catch (e) { say(e instanceof Error ? e.message : "Não consegui concluir a ação."); }
    finally { setBusy(false); }
  }

  const setCaseStatus = (c: CaseItem, s: CaseStatus) =>
    run(async () => { await api.updateCase(c.id, s); await qc.invalidateQueries({ queryKey: ["cases"] }); await qc.invalidateQueries({ queryKey: ["wallet"] }); }, `Caso de ${c.profileName}: ${CASE_STATUS_LABEL[s].toLowerCase()}.`);

  async function sendReply(e: FormEvent) {
    e.preventDefault();
    if (!replyFor || !replyText.trim()) return;
    const c = replyFor;
    await run(async () => {
      await api.replyCase(c.id, replyText.trim());
      await Promise.all([qc.invalidateQueries({ queryKey: ["cases"] }), qc.invalidateQueries({ queryKey: ["messages"] }), qc.invalidateQueries({ queryKey: ["wallet"] })]);
      setReplyFor(null); setReplyText("");
    }, `Orientação enviada para o chat de ${c.profileName}.`);
  }

  const saveUnit = (e: FormEvent) => {
    e.preventDefault();
    if (!unitId) return;
    return run(async () => { await api.updateFacility(unitId, unitStatus, unitNote.trim()); await qc.invalidateQueries({ queryKey: ["facilities"] }); }, "Status da unidade atualizado. Já aparece em Onde Ir & SUS.");
  };

  const sendCampaign = (e: FormEvent) => {
    e.preventDefault();
    if (!campMsg.trim()) return;
    return run(async () => {
      const r = await api.campaign({ theme: THEMES[themeIdx].theme, message: campMsg.trim(), targetNeighborhood: target.trim() });
      await qc.invalidateQueries({ queryKey: ["messages"] });
      say(`Campanha enviada para ${r.delivered} ${r.delivered === 1 ? "perfil" : "perfis"}.`);
    }, "Campanha enviada.");
  };

  const list = cases.data?.cases ?? [];

  return (
    <div className="space-y-8">
      <PageTitle title="Painel Territorial / Equipe" subtitle="Casos sinalizados pelo chat, em ordem de prioridade, e controle das unidades do território." />
      {flash && <div role="status" className="fixed left-1/2 top-20 z-[70] -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2 text-white shadow-lg">{flash}</div>}

      <div className="grid gap-4 sm:grid-cols-3">
        {(["VERMELHO", "AMARELO", "VERDE"] as Priority[]).map((p) => (
          <button key={p} onClick={() => setPriority(priority === p ? "" : p)} aria-pressed={priority === p}
            className={`rounded-2xl border bg-white p-4 text-left shadow-sm ${priority === p ? "border-teal-700 ring-2 ring-teal-700/20" : "border-slate-200"}`}>
            <p className="text-sm font-medium text-slate-500">{PRIORITY_LABEL[p]} · abertos</p>
            <p className={`text-3xl font-bold ${p === "VERMELHO" ? "text-red-600" : p === "AMARELO" ? "text-amber-600" : "text-emerald-600"}`}>{counts.data?.[p] ?? "–"}</p>
          </button>
        ))}
      </div>

      <section aria-labelledby="fila" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="fila" className="text-xl font-bold text-slate-800">Fila de alertas</h2>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Filtrar por prioridade" className={`${inputCls} w-auto`} value={priority} onChange={(e) => setPriority(e.target.value as Priority | "")}>
              <option value="">Todas as prioridades</option>
              {(["VERMELHO", "AMARELO", "VERDE"] as Priority[]).map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
            </select>
            <select aria-label="Filtrar por status" className={`${inputCls} w-auto`} value={status} onChange={(e) => setStatus(e.target.value as CaseStatus | "")}>
              <option value="">Todos os status</option>
              {(Object.keys(CASE_STATUS_LABEL) as CaseStatus[]).map((s) => <option key={s} value={s}>{CASE_STATUS_LABEL[s]}</option>)}
            </select>
          </div>
        </div>
        {cases.isLoading && <Spinner />}
        {cases.isError && <ErrorBox message="Não consegui carregar a fila agora." onRetry={() => cases.refetch()} />}
        {cases.data && list.length === 0 && <EmptyState title="Nenhum caso com esses filtros">Os alertas aparecem aqui quando o chat identifica algo.</EmptyState>}
        <div className="space-y-3">
          {list.map((c) => (
            <article key={c.id} className={`rounded-2xl border border-l-8 border-slate-200 bg-white p-4 shadow-sm ${BORDER[c.priority]} ${c.priority === "VERMELHO" ? "bg-red-50/40" : ""}`}>
              <div className="flex flex-wrap items-center gap-2">
                <PriorityBadge priority={c.priority} />
                <CaseStatusBadge status={c.status} />
                <span className="text-sm text-slate-500">{fmtDateTime(c.createdAt)}</span>
              </div>
              <p className="mt-2 font-semibold text-slate-900">{c.profileName} <span className="font-normal text-slate-500">· {c.relation === "TITULAR" ? "Titular" : "Dependente"} · {c.neighborhood}</span></p>
              <p className="mt-1 text-slate-700">{c.summary}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className={btnPrimary} onClick={() => { setReplyFor(c); setReplyText(""); }}>Responder no chat</button>
                <button className={btnSecondary} disabled={busy || c.status === "EM_ACOMPANHAMENTO"} onClick={() => setCaseStatus(c, "EM_ACOMPANHAMENTO")}>Em acompanhamento</button>
                <button className={btnSecondary} disabled={busy || c.status === "RESOLVIDO"} onClick={() => setCaseStatus(c, "RESOLVIDO")}>Marcar resolvido</button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="mapa" className="grid gap-6 lg:grid-cols-2">
        <div>
          <h2 id="mapa" className="mb-3 text-xl font-bold text-slate-800">Mapa territorial</h2>
          {facs.data ? <FacilityMap center={facs.data.center} facilities={units} cases={list} selectedId={unitId} onSelectFacility={setUnitId} height="26rem" /> : <Spinner />}
          <p className="mt-2 text-sm text-slate-500">Círculos grandes e coloridos são casos (vermelho, amarelo, verde). Os demais são unidades do CNES, coloridas pelo status.</p>
        </div>

        <div className="space-y-6">
          <Card>
            <h2 className="mb-3 text-lg font-semibold text-slate-800">Controle da unidade</h2>
            <form onSubmit={saveUnit} className="space-y-3">
              <div>
                <label htmlFor="unit" className="mb-1 block text-sm font-medium text-slate-600">Unidade</label>
                <select id="unit" className={inputCls} value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                  {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="ustatus" className="mb-1 block text-sm font-medium text-slate-600">Situação</label>
                <select id="ustatus" className={inputCls} value={unitStatus} onChange={(e) => setUnitStatus(e.target.value as FacilityStatusValue)}>
                  {(Object.keys(FACILITY_STATUS_LABEL) as FacilityStatusValue[]).map((s) => <option key={s} value={s}>{FACILITY_STATUS_LABEL[s]}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="unote" className="mb-1 block text-sm font-medium text-slate-600">Observação (opcional)</label>
                <input id="unote" className={inputCls} value={unitNote} maxLength={140} onChange={(e) => setUnitNote(e.target.value)} placeholder="Ex.: Vacina disponível até 16h" />
              </div>
              <button className={btnPrimary} disabled={busy || !unitId}>Atualizar unidade</button>
            </form>
          </Card>

          <Card>
            <h2 className="mb-3 text-lg font-semibold text-slate-800">Campanha preventiva</h2>
            <form onSubmit={sendCampaign} className="space-y-3">
              <div>
                <label htmlFor="theme" className="mb-1 block text-sm font-medium text-slate-600">Tema</label>
                <select id="theme" className={inputCls} value={themeIdx} onChange={(e) => { const i = Number(e.target.value); setThemeIdx(i); setCampMsg(THEMES[i].message); }}>
                  {THEMES.map((t, i) => <option key={t.theme} value={i}>{t.theme}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="cmsg" className="mb-1 block text-sm font-medium text-slate-600">Mensagem</label>
                <textarea id="cmsg" rows={3} maxLength={500} className={inputCls} value={campMsg} onChange={(e) => setCampMsg(e.target.value)} />
              </div>
              <div>
                <label htmlFor="target" className="mb-1 block text-sm font-medium text-slate-600">Bairro (deixe vazio para todos)</label>
                <input id="target" className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)} />
              </div>
              <button className={btnPrimary} disabled={busy || !campMsg.trim()}>Enviar campanha</button>
            </form>
          </Card>
        </div>
      </section>

      {replyFor && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="reply-title">
          <form onSubmit={sendReply} className="w-full max-w-lg space-y-3 rounded-2xl bg-white p-5 shadow-xl">
            <h2 id="reply-title" className="text-lg font-semibold text-slate-800">Responder {replyFor.profileName} no chat</h2>
            <p className="text-sm text-slate-500">{replyFor.summary}</p>
            <textarea autoFocus rows={4} maxLength={600} className={inputCls} value={replyText} onChange={(e) => setReplyText(e.target.value)}
              placeholder="Escreva uma orientação curta e acolhedora. A mensagem aparece no chat do cidadão." aria-label="Mensagem para o cidadão" />
            <div className="flex justify-end gap-2">
              <button type="button" className={btnSecondary} onClick={() => setReplyFor(null)}>Cancelar</button>
              <button className={btnPrimary} disabled={busy || !replyText.trim()}>Enviar orientação</button>
            </div>
          </form>
        </div>
      )}
      <Disclaimer />
    </div>
  );
}
