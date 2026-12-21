import type { ReactElement } from "react";
import { vi } from "vitest";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "../src/context/AuthContext";
import { LoginModal } from "../src/components/LoginModal";

export const ANA = { name: "Ana Souza", email: "ana@exemplo.com", picture: "https://exemplo.com/ana.jpg" };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

interface ServerOptions {
  /** Usuário já logado ao abrir a página. */
  user?: typeof ANA | null;
  /** Resposta do POST /api/auth/google. Pode devolver uma promessa pendente para testar o carregamento. */
  login?: (credential: string) => Promise<Response> | Response;
}

/** API falsa só para a autenticação. Guarda as chamadas feitas. */
export function fakeAuthServer(opts: ServerOptions = {}) {
  let user = opts.user ?? null;
  const calls: Array<{ method: string; url: string; body?: unknown }> = [];

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    calls.push({ method, url, body });

    if (url === "/api/auth/me") return user ? json({ ok: true, user }) : json({ error: "Você não está logado." }, 401);
    if (url === "/api/auth/google") {
      const res = await (opts.login ?? (() => json({ ok: true, user: ANA })))(body.credential);
      if (res.ok) user = ANA;
      return res;
    }
    if (url === "/api/auth/logout") { user = null; return json({ ok: true }); }
    return json({ error: "não mockado: " + url }, 404);
  });

  vi.stubGlobal("fetch", fetchMock);
  return { calls, fetchMock };
}

export function renderWithAuth(
  ui: ReactElement,
  { googleConfigured = true, queryClient }: { googleConfigured?: boolean; queryClient?: QueryClient } = {},
) {
  const qc = queryClient ?? new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider googleConfigured={googleConfigured}>
        {ui}
        <LoginModal />
      </AuthProvider>
    </QueryClientProvider>,
  );
}
