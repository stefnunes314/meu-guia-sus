import { describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { useAuth } from "../../src/context/AuthContext";
import { ANA, fakeAuthServer, renderWithAuth } from "../helpers";

function Probe() {
  const { status, user, logout, refresh, loginWithCredential } = useAuth();
  return (
    <>
      <p data-testid="estado">{status}:{user?.email ?? "-"}</p>
      <button onClick={() => void logout()}>sair</button>
      <button onClick={() => void refresh()}>reconferir</button>
      <button onClick={() => void loginWithCredential("tok")}>entrar</button>
    </>
  );
}

describe("AuthProvider", () => {
  it("começa carregando e vira 'anon' sem sessão (401 do /me)", async () => {
    fakeAuthServer({ user: null });
    renderWithAuth(<Probe />);
    expect(screen.getByTestId("estado").textContent).toBe("loading:-");
    await waitFor(() => expect(screen.getByTestId("estado").textContent).toBe("anon:-"));
  });

  it("restaura a sessão do cookie ao abrir a página", async () => {
    fakeAuthServer({ user: ANA });
    renderWithAuth(<Probe />);
    await waitFor(() => expect(screen.getByTestId("estado").textContent).toBe("auth:ana@exemplo.com"));
  });

  it("servidor fora do ar na abertura: trata como visitante, sem quebrar", async () => {
    const { fetchMock } = fakeAuthServer();
    fetchMock.mockImplementation(async () => { throw new TypeError("Failed to fetch"); });
    renderWithAuth(<Probe />);
    await waitFor(() => expect(screen.getByTestId("estado").textContent).toBe("anon:-"));
  });

  it("sair chama o logout no servidor e limpa o usuário", async () => {
    const { calls } = fakeAuthServer({ user: ANA });
    renderWithAuth(<Probe />);
    await waitFor(() => expect(screen.getByTestId("estado").textContent).toBe("auth:ana@exemplo.com"));
    fireEvent.click(screen.getByText("sair"));
    await waitFor(() => expect(screen.getByTestId("estado").textContent).toBe("anon:-"));
    expect(calls.some((c) => c.method === "POST" && c.url === "/api/auth/logout")).toBe(true);
  });

  it("reconferir derruba o estado quando a sessão expirou no servidor", async () => {
    const { fetchMock } = fakeAuthServer({ user: ANA });
    renderWithAuth(<Probe />);
    await waitFor(() => expect(screen.getByTestId("estado").textContent).toBe("auth:ana@exemplo.com"));
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ error: "x" }), { status: 401 }));
    fireEvent.click(screen.getByText("reconferir"));
    await waitFor(() => expect(screen.getByTestId("estado").textContent).toBe("anon:-"));
  });

  it("ao entrar, recarrega tudo que depende dos perfis (eles podem ter vindo da conta)", async () => {
    fakeAuthServer({ user: null });
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, "invalidateQueries");
    renderWithAuth(<Probe />, { queryClient: qc });
    await waitFor(() => expect(screen.getByTestId("estado").textContent).toBe("anon:-"));
    fireEvent.click(screen.getByText("entrar"));
    await waitFor(() => expect(screen.getByTestId("estado").textContent).toBe("auth:ana@exemplo.com"));
    expect(spy).toHaveBeenCalledWith();
  });

  it("ao sair, limpa carteira e conversas da tela e recarrega a lista de perfis", async () => {
    fakeAuthServer({ user: ANA });
    const qc = new QueryClient();
    qc.setQueryData(["wallet", "p1"], { secreto: true });
    qc.setQueryData(["messages", "p1"], { messages: [{ text: "dado da conta" }] });
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    renderWithAuth(<Probe />, { queryClient: qc });
    await waitFor(() => expect(screen.getByTestId("estado").textContent).toBe("auth:ana@exemplo.com"));
    fireEvent.click(screen.getByText("sair"));
    await waitFor(() => expect(screen.getByTestId("estado").textContent).toBe("anon:-"));
    expect(qc.getQueryData(["wallet", "p1"])).toBeUndefined();
    expect(qc.getQueryData(["messages", "p1"])).toBeUndefined();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["profiles"] });
  });
});
