import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useEffect } from "react";
import { api, ApiError } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type { TimelineEntry, WalletItem } from "../api/types";
import { useSession } from "../context/SessionContext";
import { Card, Disclaimer, EmptyState, ErrorBox, PageTitle, PriorityBadge, Spinner, btnPrimary, btnSecondary, inputCls } from "../components/ui";
import { fmtDate, fmtDateTime } from "../lib";

const KIND_LABEL: Record<TimelineEntry["kind"], string> = {
  CONVERSA: "Conversa", ALERTA: "Alerta",
};

function ItemList({ items, empty, seal }: { items: WalletItem[]; empty: string; seal?: boolean }) {
  if (items.length === 0) return <p className="text-slate-500">{empty}</p>;
  return (
    <ul className="space-y-2">
      {items.map((i) => (
        <li key={i.id} className="rounded-xl border border-slate-200 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-slate-800">{i.label}</span>
            <span className="text-sm text-slate-500">relato em {fmtDate(i.lastReportedAt)}</span>
          </div>
          {seal && <p className="mt-1 inline-block rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">Anotação do usuário — conferir com profissional/receita original</p>}
        </li>
      ))}
    </ul>
  );
}

export default function Wallet() {
  const { profiles, profile, setProfileId, openChat, profilesLoading } = useSession();
  const q = useQuery({
    queryKey: ["wallet", profile?.id],
    queryFn: () => api.wallet(profile!.id),
    enabled: !!profile,
    refetchInterval: 5000,
  });
  const { refresh } = useAuth();
  // Sessão expirada no meio do uso: reconfere e o RequireAuth volta a pedir o login.
  useEffect(() => {
    if (q.error instanceof ApiError && q.error.status === 401) void refresh();
  }, [q.error, refresh]);
  const w = q.data;
  const hasHistory = !!w && (w.conditions.length + w.medications.length + w.timeline.length > 0);

  if (!profilesLoading && profiles.length === 0) {
    return (
      <div className="space-y-6">
        <PageTitle title="Minha Carteira Viva" subtitle="O resumo de cada pessoa, montado a partir das conversas." />
        <EmptyState title="Você ainda não criou nenhum perfil">
          <p>Crie o seu perfil, ou o de alguém da família, para começar a montar a carteira.</p>
          <button className={`${btnPrimary} mt-3`} onClick={() => openChat({ createProfile: true })}>Criar perfil</button>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageTitle title="Minha Carteira Viva" subtitle="O resumo de cada pessoa, montado a partir das conversas. Use para organizar o cuidado e levar às consultas." />

      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="wprofile" className="font-medium text-slate-600">Perfil</label>
        <select id="wprofile" className={`${inputCls} max-w-xs`} value={profile?.id ?? ""} onChange={(e) => setProfileId(e.target.value)}>
          {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}{p.bond ? ` · ${p.bond}` : ""}</option>)}
        </select>
        <button className={btnSecondary} onClick={() => openChat({ createProfile: true })}>Novo perfil</button>
      </div>

      {(q.isLoading || !profile) && <Spinner />}
      {q.isError && <ErrorBox message="Não consegui carregar a carteira agora." onRetry={() => q.refetch()} />}

      {w && (
        <>
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-teal-800">{w.profile.name}</h2>
                <p className="text-slate-600">
                  {w.profile.relation === "TITULAR" ? "Titular" : `Dependente${w.profile.bond ? ` (${w.profile.bond})` : ""}`} · {w.profile.ageGroup}
                </p>
                <p className="text-slate-600">{w.profile.neighborhood}{w.profile.cep ? ` · CEP ${w.profile.cep}` : ""}</p>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-slate-500">Alertas ativos</p>
                {w.activeAlerts.length === 0 && <p className="text-slate-600">Nenhum alerta ativo.</p>}
                {w.activeAlerts.map((a) => (
                  <div key={a.id} className="flex items-center gap-2"><PriorityBadge priority={a.priority} /><span className="text-sm text-slate-700">{a.summary}</span></div>
                ))}
              </div>
            </div>
          </Card>

          {!hasHistory ? (
            <EmptyState title="Ainda não há histórico para este perfil">
              <p>Comece uma conversa com o agente para ver a carteira se preencher.</p>
              <button className={`${btnPrimary} mt-3`} onClick={() => openChat()}>Conversar com o agente</button>
            </EmptyState>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <h3 className="mb-3 text-lg font-semibold text-slate-800">Condições e sintomas relatados</h3>
                <ItemList items={w.conditions} empty="Nada relatado até agora." />
              </Card>
              <Card>
                <h3 className="mb-3 text-lg font-semibold text-slate-800">Medicamentos e cuidados anotados</h3>
                <ItemList items={w.medications} empty="Nenhum item anotado." seal />
              </Card>
              <Card className="lg:col-span-2">
                <h3 className="mb-3 text-lg font-semibold text-slate-800">Linha do tempo</h3>
                <ol className="space-y-3 border-l-2 border-teal-100 pl-4">
                  {w.timeline.map((t) => (
                    <li key={t.id} className="relative">
                      <span className="absolute -left-[1.4rem] top-1.5 h-3 w-3 rounded-full bg-teal-600" />
                      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
                        <span className="font-semibold text-slate-700">{KIND_LABEL[t.kind]}</span>
                        <span>{fmtDateTime(t.createdAt)}</span>
                        {t.priority && t.priority !== "VERDE" && <PriorityBadge priority={t.priority} />}
                      </div>
                      <p className="text-slate-700">{t.text}</p>
                    </li>
                  ))}
                </ol>
              </Card>
            </div>
          )}
        </>
      )}
      <p className="text-sm text-slate-500">Ver também <Link className="font-medium text-teal-700 underline" to="/onde-ir">Onde Ir & SUS</Link>.</p>
      <Disclaimer />
    </div>
  );
}
