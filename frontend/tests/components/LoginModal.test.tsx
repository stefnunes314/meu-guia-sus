import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { PRIVACY_NOTICE } from "../../src/components/LoginModal";
import { useAuth } from "../../src/context/AuthContext";
import { ANA, fakeAuthServer, renderWithAuth } from "../helpers";

// O botão oficial do Google carrega um script externo. Aqui ele vira dois botões que simulam sucesso e falha.
vi.mock("@react-oauth/google", () => ({
  GoogleOAuthProvider: ({ children }: { children: unknown }) => children,
  GoogleLogin: ({ onSuccess, onError }: { onSuccess: (r: { credential?: string }) => void; onError: () => void }) => (
    <div>
      <button onClick={() => onSuccess({ credential: "token-do-google" })}>google-ok</button>
      <button onClick={() => onSuccess({})}>google-sem-credencial</button>
      <button onClick={() => onError()}>google-falhou</button>
    </div>
  ),
}));

function Page({ reason }: { reason?: string }) {
  const { openLogin, user, status } = useAuth();
  return (
    <>
      <button onClick={() => openLogin(reason)}>abrir-login</button>
      <p data-testid="estado">{status}:{user?.name ?? "ninguém"}</p>
    </>
  );
}

async function open(reason?: string, opts?: Parameters<typeof fakeAuthServer>[0], cfg?: { googleConfigured?: boolean }) {
  const server = fakeAuthServer(opts);
  renderWithAuth(<Page reason={reason} />, cfg);
  await waitFor(() => expect(screen.getByTestId("estado").textContent).toMatch(/^(anon|auth)/));
  fireEvent.click(screen.getByText("abrir-login"));
  return server;
}

describe("LoginModal", () => {
  it("fica fechado até alguém pedir o login", async () => {
    fakeAuthServer();
    renderWithAuth(<Page />);
    await waitFor(() => expect(screen.getByTestId("estado").textContent).toBe("anon:ninguém"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("mostra título, o botão do Google e o aviso de privacidade (LGPD)", async () => {
    await open();
    expect(screen.getByRole("dialog", { name: "Entrar" })).toBeTruthy();
    expect(screen.getByText("google-ok")).toBeTruthy();
    expect(screen.getByText(PRIVACY_NOTICE)).toBeTruthy();
    expect(PRIVACY_NOTICE).toBe("Seus dados são usados apenas para identificar sua Carteira Viva e enviar alertas sem expor informações clínicas.");
  });

  it("mostra o motivo quando quem abriu informou um", async () => {
    await open("Entre para ver sua Carteira Viva.");
    expect(screen.getByText("Entre para ver sua Carteira Viva.")).toBeTruthy();
  });

  it("login com sucesso: envia só o credential, guarda o usuário e fecha o modal", async () => {
    const { calls } = await open();
    fireEvent.click(screen.getByText("google-ok"));
    await waitFor(() => expect(screen.getByTestId("estado").textContent).toBe("auth:Ana Souza"));
    expect(screen.queryByRole("dialog")).toBeNull();
    const post = calls.find((c) => c.url === "/api/auth/google");
    expect(post).toMatchObject({ method: "POST", body: { credential: "token-do-google" } });
  });

  it("mostra o carregamento enquanto o servidor responde e trava o fechamento", async () => {
    let release!: (r: Response) => void;
    await open(undefined, { login: () => new Promise<Response>((r) => (release = r)) });
    fireEvent.click(screen.getByText("google-ok"));
    expect(await screen.findByRole("status")).toBeTruthy();
    expect(screen.getByText("Entrando...")).toBeTruthy();
    expect(screen.queryByText("google-ok")).toBeNull();
    expect((screen.getByLabelText("Fechar") as HTMLButtonElement).disabled).toBe(true);
    release(new Response(JSON.stringify({ ok: true, user: ANA }), { status: 200 }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("servidor recusa o token: mensagem amigável, modal aberto, ninguém logado e dá para tentar de novo", async () => {
    await open(undefined, {
      login: () => new Response(JSON.stringify({ error: "Não foi possível confirmar seu login com o Google. Tente de novo." }), { status: 401 }),
    });
    fireEvent.click(screen.getByText("google-ok"));
    expect((await screen.findByRole("alert")).textContent).toContain("Não foi possível confirmar seu login");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByTestId("estado").textContent).toBe("anon:ninguém");
    expect(screen.getByText("google-ok")).toBeTruthy(); // botão volta
  });

  it("servidor fora do ar: mensagem genérica, sem detalhe técnico", async () => {
    const server = await open();
    // a rede cai só na hora do login:
    server.fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input) === "/api/auth/google") throw new TypeError("Failed to fetch");
      return new Response(JSON.stringify({ error: "x" }), { status: 401 });
    });
    fireEvent.click(screen.getByText("google-ok"));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/Não consegui falar com o servidor/);
    expect(alert.textContent).not.toMatch(/TypeError|Failed to fetch/);
  });

  it("o Google não consegue abrir o login (onError): orienta o usuário", async () => {
    await open();
    fireEvent.click(screen.getByText("google-falhou"));
    expect((await screen.findByRole("alert")).textContent).toMatch(/login do Google/);
    expect(screen.getByTestId("estado").textContent).toBe("anon:ninguém");
  });

  it("resposta do Google sem credential: erro amigável e nenhuma chamada ao servidor", async () => {
    const { calls } = await open();
    fireEvent.click(screen.getByText("google-sem-credencial"));
    expect((await screen.findByRole("alert")).textContent).toMatch(/não enviou a confirmação/);
    expect(calls.some((c) => c.url === "/api/auth/google")).toBe(false);
  });

  it("Esc e o botão Fechar fecham; reabrir começa sem o erro anterior", async () => {
    await open();
    fireEvent.click(screen.getByText("google-falhou"));
    await screen.findByRole("alert");
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByText("abrir-login"));
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByLabelText("Fechar"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("sem VITE_GOOGLE_CLIENT_ID: avisa que o login não está configurado em vez de quebrar", async () => {
    await open(undefined, undefined, { googleConfigured: false });
    expect(screen.getByRole("alert").textContent).toMatch(/não foi configurado/);
    expect(screen.queryByText("google-ok")).toBeNull();
  });
});
