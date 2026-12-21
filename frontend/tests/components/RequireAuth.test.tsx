import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { RequireAuth } from "../../src/components/RequireAuth";
import { ANA, fakeAuthServer, renderWithAuth } from "../helpers";

vi.mock("@react-oauth/google", () => ({
  GoogleOAuthProvider: ({ children }: { children: unknown }) => children,
  GoogleLogin: () => <button>google-ok</button>,
}));

const Secret = () => <p>conteúdo da Carteira Viva</p>;

describe("RequireAuth", () => {
  it("enquanto confere a sessão, não mostra o conteúdo", async () => {
    fakeAuthServer({ user: ANA });
    renderWithAuth(<RequireAuth reason="Entre para ver."><Secret /></RequireAuth>);
    expect(screen.queryByText("conteúdo da Carteira Viva")).toBeNull();
    await screen.findByText("conteúdo da Carteira Viva");
  });

  it("visitante não vê o conteúdo e recebe um convite que abre o login com o motivo", async () => {
    fakeAuthServer({ user: null });
    renderWithAuth(<RequireAuth reason="Entre para ver sua Carteira Viva."><Secret /></RequireAuth>);
    fireEvent.click(await screen.findByRole("button", { name: "Entrar com Google" }));
    expect(screen.queryByText("conteúdo da Carteira Viva")).toBeNull();
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("Entre para ver sua Carteira Viva.");
  });

  it("logado vê o conteúdo e deixa de ver o convite", async () => {
    fakeAuthServer({ user: ANA });
    renderWithAuth(<RequireAuth reason="x"><Secret /></RequireAuth>);
    await waitFor(() => expect(screen.getByText("conteúdo da Carteira Viva")).toBeTruthy());
    expect(screen.queryByText("Entre para continuar")).toBeNull();
  });
});
