import { NavLink } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Home, LayoutDashboard, MapPinned, MessageCircle, WalletCards } from "lucide-react";
import { api } from "../api/client";
import { useSession } from "../context/SessionContext";
import logoPin from "../assets/logo-pin.png";

const LINKS = [
  { to: "/", label: "Início", icon: Home },
  { to: "/onde-ir", label: "Onde Ir", icon: MapPinned },
  { to: "/carteira", label: "Carteira Viva", icon: WalletCards },
  { to: "/painel", label: "Painel Equipe", icon: LayoutDashboard },
] as const;

/** Indica se há caso vermelho (urgência) ainda não resolvido. */
function useUrgentOpen() {
  const q = useQuery({
    queryKey: ["cases", "", ""],
    queryFn: () => api.cases({}),
    refetchInterval: 5000,
    select: (d) => d.counts.VERMELHO > 0,
  });
  return q.data === true;
}

export function Header() {
  const { openChat } = useSession();
  const urgent = useUrgentOpen();

  return (
    <>
      <header className="sticky top-4 z-40 mx-auto my-4 max-w-6xl px-4">
        <nav
          aria-label="Navegação principal"
          className="flex items-center justify-between gap-3 rounded-full border border-sky-100/80 bg-white/90 py-2 pl-4 pr-2 shadow-sm backdrop-blur-md"
        >
          {/* Esquerda: logo */}
          <NavLink to="/" aria-label="Meu Guia SUS, página inicial" className="flex shrink-0 items-center gap-2">
            <img src={logoPin} alt="" width={26} height={32} className="h-8 w-auto" />
            <span className="text-lg leading-none text-slate-800">
              <span className="font-medium">Meu Guia</span> <span className="font-extrabold text-teal-700">SUS</span>
            </span>
          </NavLink>

          {/* Centro: links (somente md+) */}
          <ul className="hidden items-center gap-1 md:flex">
            {LINKS.map((l) => (
              <li key={l.to}>
                <NavLink
                  to={l.to}
                  end={l.to === "/"}
                  className={({ isActive }) =>
                    `relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-1.5 text-[15px] transition ${
                      isActive ? "bg-teal-50 font-semibold text-teal-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`
                  }
                >
                  {l.label}
                  {l.to === "/painel" && urgent && (
                    <>
                      <span className="h-2 w-2 rounded-full bg-red-600" aria-hidden />
                      <span className="sr-only">, há caso de urgência em aberto</span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>

          {/* Direita: ações */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              onClick={() => openChat()}
              className="inline-flex min-h-10 items-center gap-2 rounded-full bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 sm:px-5"
            >
              <MessageCircle size={16} aria-hidden />
              Falar com Agente
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile: barra inferior fixa com as 4 áreas */}
      <nav aria-label="Navegação principal (celular)" className="fixed inset-x-0 bottom-0 z-40 border-t border-sky-100 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        <ul className="mx-auto grid max-w-md grid-cols-4">
          {LINKS.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={to === "/"}
                className={({ isActive }) =>
                  `relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${isActive ? "font-semibold text-teal-800" : "text-slate-500"}`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={`relative grid h-7 w-12 place-items-center rounded-full ${isActive ? "bg-teal-50" : ""}`}>
                      <Icon size={20} aria-hidden />
                      {to === "/painel" && urgent && (
                        <>
                          <span className="absolute right-2 top-0.5 h-2 w-2 rounded-full bg-red-600" aria-hidden />
                          <span className="sr-only">, há caso de urgência em aberto</span>
                        </>
                      )}
                    </span>
                    {label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
