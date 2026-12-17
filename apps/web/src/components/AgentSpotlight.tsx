import { useSession } from "../context/SessionContext";
import illustration from "../assets/online-doctor.svg";
import { btnPrimary } from "./ui";

const QUICK = [
  { label: "Onde tomo vacina?", ask: "Onde tomo vacina?" },
  { label: "Sinais de alerta", ask: "Quais são os sinais de alerta para procurar uma UPA ou o SAMU?" },
  { label: "Meus remédios", ask: "Preciso de ajuda com meus remédios e minhas receitas." },
];

export function AgentSpotlight() {
  const { openChat } = useSession();
  return (
    <section aria-labelledby="agente-destaque" className="grid items-center gap-8 overflow-hidden rounded-3xl border border-teal-100 bg-gradient-to-br from-teal-50 via-white to-teal-50 p-6 shadow-sm sm:p-10 md:grid-cols-2">
      <div>
        <h2 id="agente-destaque" className="text-2xl font-bold text-teal-800 sm:text-3xl">Fale com o Agente Comunitário</h2>
        <p className="mt-3 text-lg text-slate-700">
          Ele ajuda a tirar dúvidas, reconhecer sinais de alerta e achar a unidade certa no SUS. Você pode escrever, mandar áudio ou foto.
        </p>

        <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Perguntas rápidas">
          {QUICK.map((q) => (
            <button
              key={q.label}
              onClick={() => openChat({ send: q.ask })}
              className="min-h-11 rounded-full border border-teal-200 bg-white px-4 text-base font-medium text-teal-800 shadow-sm transition hover:border-teal-400 hover:bg-teal-50"
            >
              {q.label}
            </button>
          ))}
        </div>

        <button className={`${btnPrimary} mt-6`} onClick={() => openChat()}>Conversar agora</button>
        <p className="mt-3 text-xs text-slate-500">Orientação e navegação no SUS. Não substitui avaliação médica.</p>
      </div>

      <div className="relative mx-auto w-full max-w-md">
        <div className="absolute inset-x-6 bottom-6 top-20 rounded-full bg-teal-100/60" aria-hidden />
        <img src={illustration} alt="Ilustração de uma médica atendendo online pelo celular" className="relative mt-16 w-full" width={500} height={500} />
        <div className="absolute right-0 top-0 w-52 rounded-2xl rounded-tr-sm border border-slate-200 bg-white p-3 text-sm text-slate-800 shadow-lg sm:w-60" aria-hidden>
          <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-teal-700"><span className="h-2 w-2 rounded-full bg-emerald-500" />Agente Comunitário · online</p>
          Oi! Posso ajudar a achar a unidade de saúde mais perto de você. 👋
        </div>
        <p className="mt-1 text-right text-[11px] text-slate-400">
          Ilustração por <a className="underline" href="https://storyset.com/online" target="_blank" rel="noreferrer">Storyset</a>
        </p>
      </div>
    </section>
  );
}
