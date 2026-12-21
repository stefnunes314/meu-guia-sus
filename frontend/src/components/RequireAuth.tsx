import type { ReactNode } from "react";
import { LockKeyhole } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Card, Spinner, btnPrimary } from "./ui";

/** Mostra o conteúdo só para quem está logado. Visitantes veem um convite para entrar. */
export function RequireAuth({ children, reason }: { children: ReactNode; reason: string }) {
  const { status, openLogin } = useAuth();
  if (status === "loading") return <Spinner label="Verificando seu acesso..." />;
  if (status === "auth") return <>{children}</>;
  return (
    <Card className="mx-auto max-w-lg text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-teal-50 text-teal-700"><LockKeyhole size={22} aria-hidden /></span>
      <h2 className="mt-4 text-xl font-bold text-slate-900">Entre para continuar</h2>
      <p className="mt-2 text-slate-600">{reason}</p>
      <button className={`${btnPrimary} mt-5`} onClick={() => openLogin(reason)}>Entrar com Google</button>
    </Card>
  );
}
