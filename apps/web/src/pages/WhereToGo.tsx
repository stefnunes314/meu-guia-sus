import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { NeedFilter } from "../api/types";
import { useSession } from "../context/SessionContext";
import { FacilityCard } from "../components/FacilityCard";
import { FacilityMap } from "../components/FacilityMap";
import { Card, Disclaimer, EmptyState, ErrorBox, PageTitle, Spinner, btnPrimary, btnSecondary, inputCls } from "../components/ui";
import { NEED_OPTIONS } from "../lib";

export default function WhereToGo() {
  const [params, setParams] = useSearchParams();
  const busca = params.get("busca") ?? "";
  const tipo = (params.get("tipo") ?? "") as NeedFilter;
  const [buscaInput, setBuscaInput] = useState(busca);
  const [tipoInput, setTipoInput] = useState<string>(tipo);
  const [selected, setSelected] = useState<string | null>(null);
  const { openChat } = useSession();

  useEffect(() => { setBuscaInput(busca); setTipoInput(tipo); }, [busca, tipo]);

  const q = useQuery({
    queryKey: ["facilities", busca, tipo],
    queryFn: () => api.facilities({ busca, tipo }),
    refetchInterval: 5000, // reflete mudanças de status feitas pela equipe
  });
  const rights = useQuery({ queryKey: ["rights"], queryFn: api.rights, select: (d) => d.rights });

  function submit(e: FormEvent) {
    e.preventDefault();
    const next = new URLSearchParams();
    if (buscaInput.trim()) next.set("busca", buscaInput.trim());
    if (tipoInput) next.set("tipo", tipoInput);
    setParams(next);
  }

  const list = q.data?.facilities ?? [];

  return (
    <div className="space-y-8">
      <PageTitle title="Onde Ir & Direitos SUS" subtitle="Unidades reais da rede (CNES), com a situação informada pela equipe do território." />

      <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-[1fr_1fr_auto]">
        <div>
          <label htmlFor="busca" className="mb-1 block text-sm font-medium text-slate-600">CEP ou bairro</label>
          <input id="busca" className={inputCls} value={buscaInput} onChange={(e) => setBuscaInput(e.target.value)} placeholder="Ex.: 24753-000 ou Rio do Ouro" />
        </div>
        <div>
          <label htmlFor="tipo" className="mb-1 block text-sm font-medium text-slate-600">Tipo de serviço</label>
          <select id="tipo" className={inputCls} value={tipoInput} onChange={(e) => setTipoInput(e.target.value)}>
            {NEED_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <button type="submit" className={`${btnPrimary} sm:self-end`}>Buscar unidades</button>
      </form>

      {q.data?.notice && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-800">{q.data.notice}</div>
      )}

      {q.isLoading && <Spinner label="Buscando unidades..." />}
      {q.isError && <ErrorBox message="Não consegui buscar as unidades agora." onRetry={() => q.refetch()} />}

      {q.data && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="order-2 max-h-[34rem] space-y-3 overflow-y-auto pr-1 lg:order-1" aria-label="Lista de unidades">
            {list.length === 0 && <EmptyState title="Nenhuma unidade encontrada">Tente outro tipo de serviço ou outro bairro.</EmptyState>}
            {list.map((f) => <FacilityCard key={f.id} f={f} selected={selected === f.id} onSelect={() => setSelected(f.id)} />)}
          </div>
          <div className="order-1 lg:order-2">
            <FacilityMap center={q.data.center} facilities={list} selectedId={selected} onSelectFacility={setSelected} />
            <p className="mt-2 text-sm text-slate-500">Distâncias em linha reta, só como referência.</p>
          </div>
        </div>
      )}

      <section aria-labelledby="direitos">
        <h2 id="direitos" className="mb-4 text-xl font-bold text-slate-800">Direitos e programas do SUS</h2>
        {rights.isLoading && <Spinner />}
        {rights.isError && <ErrorBox message="Não consegui carregar os programas agora." onRetry={() => rights.refetch()} />}
        <div className="grid gap-4 md:grid-cols-2">
          {rights.data?.map((r) => (
            <Card key={r.id}>
              <h3 className="font-semibold text-teal-800">{r.title}</h3>
              <p className="mt-2 text-sm font-medium text-slate-500">Para que serve</p>
              <p className="text-slate-700">{r.forWhat}</p>
              <p className="mt-2 text-sm font-medium text-slate-500">O que costuma pedir</p>
              <ul className="list-disc pl-5 text-slate-700">{r.commonRequests.map((c) => <li key={c}>{c}</li>)}</ul>
              <div className="mt-4 flex flex-wrap gap-2">
                <button className={btnSecondary} onClick={() => openChat({ draft: r.askTopic })}>Perguntar ao Agente</button>
                {r.need && <button className={btnSecondary} onClick={() => setParams({ tipo: r.need })}>Ver unidades</button>}
              </div>
            </Card>
          ))}
        </div>
      </section>
      <Disclaimer />
    </div>
  );
}
