import { useEffect, useRef, useState } from "react";
import { LogIn, LogOut } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import type { AuthUser } from "../api/types";

function Avatar({ user, size = 32 }: { user: AuthUser; size?: number }) {
  const [failed, setFailed] = useState(false);
  const initial = (user.name.trim()[0] ?? "?").toUpperCase();
  const style = { width: size, height: size };
  if (user.picture && !failed) {
    return <img src={user.picture} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} style={style} className="rounded-full object-cover" />;
  }
  return <span style={style} className="grid place-items-center rounded-full bg-teal-100 text-sm font-semibold text-teal-800" aria-hidden>{initial}</span>;
}

/** Entrar (visitante) ou foto/nome com opção Sair (logado). */
export function UserMenu() {
  const { status, user, openLogin, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); window.removeEventListener("keydown", onKey); };
  }, [open]);

  if (status === "loading") return <span className="h-8 w-8" aria-hidden />;

  if (!user) {
    return (
      <button onClick={() => openLogin()} aria-label="Entrar"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-slate-600 transition hover:bg-slate-100 hover:text-slate-900">
        <LogIn size={16} aria-hidden />
        <span className="hidden sm:inline">Entrar</span>
      </button>
    );
  }

  const firstName = user.name.split(/\s+/)[0];
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open} aria-label={`Conta de ${user.name}`}
        className="inline-flex min-h-10 items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm text-slate-700 transition hover:bg-slate-100">
        <Avatar user={user} />
        <span className="hidden max-w-[7rem] truncate md:inline">{firstName}</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-12 z-50 w-64 rounded-2xl border border-sky-100 bg-white p-2 shadow-lg">
          <div className="px-3 py-2">
            <p className="truncate font-medium text-slate-800">{user.name}</p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
          </div>
          <button role="menuitem" disabled={leaving}
            onClick={async () => { setLeaving(true); try { await logout(); } finally { setLeaving(false); setOpen(false); } }}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-50">
            <LogOut size={16} aria-hidden /> {leaving ? "Saindo..." : "Sair"}
          </button>
        </div>
      )}
    </div>
  );
}
