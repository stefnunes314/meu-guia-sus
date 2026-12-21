import { useEffect, useRef, useState } from "react";
import { GoogleLogin } from "@react-oauth/google";
import { X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import logoPin from "../assets/logo-pin.png";

const GENERIC_ERROR = "Não consegui entrar agora. Tente de novo em instantes.";

export const PRIVACY_NOTICE =
  "Seus dados são usados apenas para identificar sua Carteira Viva e enviar alertas sem expor informações clínicas.";

export function LoginModal() {
  const { loginOpen, loginReason, closeLogin, loginWithCredential, googleConfigured } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Cada abertura começa limpa.
  useEffect(() => {
    if (loginOpen) { setError(null); setBusy(false); closeRef.current?.focus(); }
  }, [loginOpen]);

  useEffect(() => {
    if (!loginOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) closeLogin(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [loginOpen, busy, closeLogin]);

  if (!loginOpen) return null;

  async function onCredential(credential: string | undefined) {
    if (!credential) { setError("O Google não enviou a confirmação. Tente de novo."); return; }
    setBusy(true); setError(null);
    try {
      await loginWithCredential(credential);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : GENERIC_ERROR);
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] grid place-items-center bg-slate-900/40 p-4 backdrop-blur-sm"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) closeLogin(); }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="login-title"
        className="relative w-full max-w-md rounded-3xl border border-sky-100 bg-white p-8 shadow-xl">
        <button ref={closeRef} onClick={closeLogin} disabled={busy} aria-label="Fechar"
          className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40">
          <X size={20} aria-hidden />
        </button>

        <div className="flex flex-col items-center text-center">
          <img src={logoPin} alt="" width={44} height={54} className="h-14 w-auto" />
          <p className="mt-2 text-xl leading-none text-slate-800">
            <span className="font-medium">Meu Guia</span> <span className="font-extrabold text-teal-700">SUS</span>
          </p>
          <h2 id="login-title" className="mt-6 text-2xl font-bold text-slate-900">Entrar</h2>
          <p className="mt-2 text-slate-600">{loginReason ?? "Entre para acessar sua Carteira Viva."}</p>
        </div>

        <div className="mt-6 flex min-h-12 flex-col items-center justify-center gap-3">
          {busy ? (
            <div role="status" className="flex items-center gap-3 text-slate-600">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-teal-700 border-t-transparent" />
              Entrando...
            </div>
          ) : googleConfigured ? (
            <GoogleLogin
              shape="pill"
              text="continue_with"
              theme="outline"
              size="large"
              onSuccess={(res) => void onCredential(res.credential)}
              onError={() => setError("Não consegui abrir o login do Google. Confira se o navegador não bloqueou a janela e tente de novo.")}
            />
          ) : (
            <p role="alert" className="rounded-2xl bg-amber-50 px-4 py-3 text-center text-sm text-amber-800">
              O login com Google ainda não foi configurado neste ambiente.
            </p>
          )}

          {error && (
            <p role="alert" className="w-full rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm text-amber-800">
              {error}
            </p>
          )}
        </div>

        <p className="mt-6 text-center text-xs leading-relaxed text-slate-500">{PRIVACY_NOTICE}</p>
      </div>
    </div>
  );
}
