import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { useSession } from "../context/SessionContext";
import { Card, Disclaimer, ErrorBox, Spinner, btnPrimary, btnSecondary, inputCls } from "../components/ui";
import { NEED_OPTIONS } from "../lib";
import doctorImg from "../assets/doctor.jpg";
import familyImg from "../assets/family.png";
import { AgentSpotlight } from "../components/AgentSpotlight";

export default function Home() {
  const nav = useNavigate();
  const { openChat } = useSession();
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState("");
  const rights = useQuery({ queryKey: ["rights"], queryFn: api.rights, select: (d) => d.rights });

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = new URLSearchParams();
    if (busca.trim()) q.set("busca", busca.trim());
    if (tipo) q.set("tipo", tipo);
    nav(`/onde-ir?${q}`);
  }

  return (
    <>
      <section
        className="relative isolate overflow-hidden bg-slate-200 bg-cover bg-[position:70%_center] sm:bg-center"
        style={{ backgroundImage: `url(${doctorImg})` }}
      >
        <div className="absolute inset-0 bg-white/85 lg:bg-transparent lg:bg-gradient-to-r lg:from-white lg:from-30% lg:via-white/85 lg:to-white/0" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-4 py-10 sm:py-14 lg:py-20">
          <div className="max-w-xl">
            <h1 className="text-3xl font-bold leading-tight text-teal-800 sm:text-4xl">
              Cuidar de você e da sua família no SUS, sem complicação
            </h1>
            <p className="mt-3 text-lg text-slate-700">
              Encontre a unidade de saúde mais perto, organize os cuidados de quem você ama e converse por texto, áudio ou foto.
            </p>
            <p className="mt-3 rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-800">
              Aqui você recebe orientação e ajuda para navegar no SUS. Não fazemos diagnóstico nem indicamos remédio.
            </p>

            <form onSubmit={submit} className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-lg sm:grid-cols-2" aria-label="Busca rápida de unidades">
              <div>
                <label htmlFor="busca" className="mb-1 block text-sm font-medium text-slate-600">CEP ou bairro</label>
                <input id="busca" className={inputCls} placeholder="Ex.: 24753-000 ou Rio do Ouro" value={busca} onChange={(e) => setBusca(e.target.value)} />
              </div>
              <div>
                <label htmlFor="tipo" className="mb-1 block text-sm font-medium text-slate-600">O que você precisa?</label>
                <select id="tipo" className={inputCls} value={tipo} onChange={(e) => setTipo(e.target.value)}>
                  {NEED_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <button className={`${btnPrimary} sm:col-span-2`} type="submit">Buscar unidades</button>
            </form>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-10 px-4 pb-32 pt-10">
      <AgentSpotlight />

      <section aria-labelledby="areas">
        <h2 id="areas" className="mb-4 text-xl font-bold text-slate-800">Áreas de cuidado</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="border-red-200">
            <h3 className="text-lg font-semibold text-red-700">Urgência e sinais de alerta</h3>
            <p className="mt-2 text-slate-600">Dor no peito, falta de ar, desmaio, dificuldade para falar ou sangramento forte: não espere.</p>
            <p className="mt-2 font-semibold text-slate-800">Procure uma UPA ou ligue <span className="text-red-600">SAMU 192</span>.</p>
            <Link to="/onde-ir?tipo=UPA" className={`${btnSecondary} mt-4`}>Ver UPAs perto</Link>
          </Card>
          <Card>
            <h3 className="text-lg font-semibold text-teal-800">Acompanhamento familiar</h3>
            <p className="mt-2 text-slate-600">Rotina de cuidados, dependentes e o resumo de cada pessoa na Carteira Viva.</p>
            <Link to="/carteira" className={`${btnSecondary} mt-4`}>Abrir Carteira Viva</Link>
          </Card>
          <Card>
            <h3 className="text-lg font-semibold text-teal-800">Atenção Básica e SUS</h3>
            <p className="mt-2 text-slate-600">Sua UBS, os documentos que costumam pedir e os serviços da rede local.</p>
            <Link to="/onde-ir?tipo=UBS" className={`${btnSecondary} mt-4`}>Achar minha UBS</Link>
          </Card>
        </div>
      </section>

      <section aria-labelledby="programas">
        <h2 id="programas" className="mb-4 text-xl font-bold text-slate-800">Programas e serviços gratuitos do SUS</h2>
        {rights.isLoading && <Spinner />}
        {rights.isError && <ErrorBox message="Não consegui carregar os programas agora." onRetry={() => rights.refetch()} />}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rights.data?.map((r) => (
            <Card key={r.id} className="flex flex-col">
              <h3 className="font-semibold text-teal-800">{r.title}</h3>
              <p className="mt-1 flex-1 text-slate-600">{r.summary}</p>
              <button className={`${btnSecondary} mt-4`} onClick={() => openChat({ draft: r.askTopic })}>Perguntar ao Agente</button>
            </Card>
          ))}
        </div>
      </section>

      <section aria-labelledby="familia" className="grid items-center gap-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 md:grid-cols-2">
        <div>
          <h2 id="familia" className="text-xl font-bold text-teal-800">Acompanhamento em família</h2>
          <p className="mt-2 text-slate-600">
            Quem cuida de alguém pode registrar lembretes, acompanhar a rotina de cada pessoa e avisar a equipe quando algo muda.
            Tudo fica organizado na Carteira Viva, perfil por perfil.
          </p>
          <Link to="/carteira" className={`${btnSecondary} mt-4`}>Ver a Carteira Viva</Link>
        </div>
        <figure className="mx-auto w-full max-w-xs">
          <img src={familyImg} alt="Família se apoiando para cuidar de um parente em cadeira de rodas" className="w-full" width={749} height={760} loading="lazy" />
          <figcaption className="mt-1 text-right text-[11px] text-slate-400">
            Ilustração por <a className="underline" href="https://storyset.com" target="_blank" rel="noreferrer">Storyset</a>
          </figcaption>
        </figure>
      </section>

      <Disclaimer />
      </div>
    </>
  );
}
