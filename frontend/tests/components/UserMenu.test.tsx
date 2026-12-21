import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { UserMenu } from "../../src/components/UserMenu";
import { ANA, fakeAuthServer, renderWithAuth } from "../helpers";

vi.mock("@react-oauth/google", () => ({
  GoogleOAuthProvider: ({ children }: { children: unknown }) => children,
  GoogleLogin: () => <button>google-ok</button>,
}));

describe("UserMenu", () => {
  it("visitante vê 'Entrar', que abre o modal de login", async () => {
    fakeAuthServer({ user: null });
    renderWithAuth(<UserMenu />);
    fireEvent.click(await screen.findByRole("button", { name: "Entrar" }));
    expect(screen.getByRole("dialog", { name: "Entrar" })).toBeTruthy();
  });

  it("logado vê a foto e o primeiro nome; o menu mostra nome, e-mail e Sair", async () => {
    fakeAuthServer({ user: ANA });
    renderWithAuth(<UserMenu />);
    const trigger = await screen.findByRole("button", { name: "Conta de Ana Souza" });
    expect(trigger.textContent).toContain("Ana");
    expect(trigger.querySelector("img")?.getAttribute("src")).toBe(ANA.picture);
    expect(trigger.querySelector("img")?.getAttribute("referrerpolicy")).toBe("no-referrer");

    fireEvent.click(trigger);
    expect(screen.getByText("ana@exemplo.com")).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /Sair/ })).toBeTruthy();
  });

  it("Sair desloga e volta a mostrar 'Entrar'", async () => {
    const { calls } = fakeAuthServer({ user: ANA });
    renderWithAuth(<UserMenu />);
    fireEvent.click(await screen.findByRole("button", { name: "Conta de Ana Souza" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Sair/ }));
    expect(await screen.findByRole("button", { name: "Entrar" })).toBeTruthy();
    expect(calls.some((c) => c.url === "/api/auth/logout" && c.method === "POST")).toBe(true);
  });

  it("foto que não carrega vira a inicial do nome", async () => {
    fakeAuthServer({ user: ANA });
    renderWithAuth(<UserMenu />);
    const trigger = await screen.findByRole("button", { name: "Conta de Ana Souza" });
    fireEvent.error(trigger.querySelector("img")!);
    await waitFor(() => expect(trigger.querySelector("img")).toBeNull());
    expect(trigger.textContent).toContain("A");
  });

  it("sem foto no cadastro usa a inicial", async () => {
    fakeAuthServer({ user: { ...ANA, picture: null as unknown as string } });
    renderWithAuth(<UserMenu />);
    const trigger = await screen.findByRole("button", { name: "Conta de Ana Souza" });
    expect(trigger.querySelector("img")).toBeNull();
  });

  it("Esc fecha o menu", async () => {
    fakeAuthServer({ user: ANA });
    renderWithAuth(<UserMenu />);
    fireEvent.click(await screen.findByRole("button", { name: "Conta de Ana Souza" }));
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });
});
