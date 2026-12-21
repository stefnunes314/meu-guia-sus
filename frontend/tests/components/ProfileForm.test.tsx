import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProfileForm } from "../../src/components/ProfileForm";
import { AuthProvider } from "../../src/context/AuthContext";
import { SessionProvider } from "../../src/context/SessionContext";
import type { Profile } from "../../src/api/types";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** API falsa de perfis: guarda o que foi criado e responde a lista. */
function fakeProfilesApi(initial: Profile[] = [], create?: (body: Record<string, unknown>) => Response) {
  const list = [...initial];
  const posts: Array<Record<string, unknown>> = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url === "/api/auth/me") return json({ error: "x" }, 401);
    if (url === "/api/profiles" && method === "GET") return json({ profiles: list });
    if (url === "/api/profiles" && method === "POST") {
      const body = JSON.parse(init!.body as string);
      posts.push(body);
      if (create) return create(body);
      const p: Profile = { id: `p-${list.length + 1}`, neighborhood: body.neighborhood, name: body.name, relation: body.relation, ageGroup: body.ageGroup, bond: body.bond };
      list.push(p);
      return json({ profile: p }, 201);
    }
    return json({ messages: [] }); // /api/chat/messages dos perfis criados
  }));
  return { posts, list };
}

function renderForm() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider googleConfigured={false}>
        <SessionProvider><ProfileForm /></SessionProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

const fill = (o: { name?: string; age?: string; nb?: string; cep?: string }) => {
  if (o.name !== undefined) fireEvent.change(screen.getByLabelText("Nome ou apelido"), { target: { value: o.name } });
  if (o.age !== undefined) fireEvent.change(screen.getByLabelText("Faixa de idade"), { target: { value: o.age } });
  if (o.nb !== undefined) fireEvent.change(screen.getByLabelText("Bairro"), { target: { value: o.nb } });
  if (o.cep !== undefined) fireEvent.change(screen.getByLabelText(/CEP/), { target: { value: o.cep } });
};
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Criar perfil" }));

describe("ProfileForm", () => {
  it("primeiro perfil: explica o motivo, vem como 'Para mim' e não tem Cancelar", async () => {
    fakeProfilesApi();
    renderForm();
    await screen.findByText("Antes de conversar, crie um perfil");
    expect((screen.getByLabelText(/Para mim/) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByRole("button", { name: "Cancelar" })).toBeNull();
    expect(screen.getByText(/Não pedimos CPF nem dados de saúde/)).toBeTruthy();
  });

  it.each([
    ["sem nome", { name: " ", age: "Adulto (18 a 59)", nb: "Rio do Ouro" }, /nome ou apelido/],
    ["sem faixa de idade", { name: "Ana", nb: "Rio do Ouro" }, /faixa de idade/],
    ["sem bairro", { name: "Ana", age: "Adulto (18 a 59)", nb: "" }, /bairro/],
    ["CEP incompleto", { name: "Ana", age: "Adulto (18 a 59)", nb: "Rio do Ouro", cep: "123" }, /CEP/],
  ])("valida no navegador antes de enviar (%s)", async (_n, values, msg) => {
    const { posts } = fakeProfilesApi();
    renderForm();
    await screen.findByText("Antes de conversar, crie um perfil");
    fill(values);
    submit();
    expect((await screen.findByRole("alert")).textContent).toMatch(msg);
    expect(posts).toHaveLength(0);
  });

  it("envia os dados limpos (nome sem espaços, CEP só se preenchido) e passa a usar o perfil criado", async () => {
    const { posts } = fakeProfilesApi();
    renderForm();
    await screen.findByText("Antes de conversar, crie um perfil");
    fill({ name: "  Ana  ", age: "Adulto (18 a 59)", nb: " Rio do Ouro " });
    submit();
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({ name: "Ana", relation: "TITULAR", ageGroup: "Adulto (18 a 59)", neighborhood: "Rio do Ouro" });
    expect(localStorage.getItem("cuidasus:profile")).toBe("p-1");
  });

  it("dependente: mostra o vínculo e envia junto com o CEP", async () => {
    const { posts } = fakeProfilesApi();
    renderForm();
    await screen.findByText("Antes de conversar, crie um perfil");
    fireEvent.click(screen.getByLabelText("Para alguém da família"));
    fireEvent.change(screen.getByLabelText("Quem é para você?"), { target: { value: "Pai" } });
    fill({ name: "Seu João", age: "Idoso (60 ou mais)", nb: "Rio do Ouro", cep: "24753-000" });
    submit();
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({ name: "Seu João", relation: "DEPENDENTE", bond: "Pai", ageGroup: "Idoso (60 ou mais)", neighborhood: "Rio do Ouro", cep: "24753-000" });
  });

  it("quem já tem perfil titular só pode criar dependentes e pode cancelar", async () => {
    fakeProfilesApi([{ id: "p-0", name: "Ana", relation: "TITULAR", ageGroup: "Adulto (18 a 59)", neighborhood: "Rio do Ouro" }]);
    renderForm();
    await screen.findByText("Novo perfil");
    const mim = screen.getByLabelText(/Para mim/) as HTMLInputElement;
    expect(mim.disabled).toBe(true);
    expect((screen.getByLabelText("Para alguém da família") as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeTruthy();
  });

  it("erro do servidor aparece em linguagem simples e o formulário continua preenchido", async () => {
    fakeProfilesApi([], () => json({ error: "Você já tem 10 perfis, que é o limite." }, 409));
    renderForm();
    await screen.findByText("Antes de conversar, crie um perfil");
    fill({ name: "Ana", age: "Adulto (18 a 59)", nb: "Rio do Ouro" });
    submit();
    expect((await screen.findByRole("alert")).textContent).toMatch(/limite/);
    expect((screen.getByLabelText("Nome ou apelido") as HTMLInputElement).value).toBe("Ana");
    expect((screen.getByRole("button", { name: "Criar perfil" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("enquanto cria, mostra 'Criando...' e trava o botão", async () => {
    let release!: (r: Response) => void;
    fakeProfilesApi([], () => { throw new Error("não usado"); });
    const fetchMock = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === "/api/profiles" && (init?.method ?? "GET") === "POST") return new Promise<Response>((r) => (release = r));
      return json({ profiles: [] });
    });
    renderForm();
    await screen.findByText("Antes de conversar, crie um perfil");
    fill({ name: "Ana", age: "Adulto (18 a 59)", nb: "Rio do Ouro" });
    submit();
    const btn = await screen.findByRole("button", { name: "Criando..." });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    release(json({ profile: { id: "p-9", name: "Ana", relation: "TITULAR", ageGroup: "Adulto (18 a 59)", neighborhood: "Rio do Ouro" } }, 201));
  });
});

describe("ProfileForm e o login", () => {
  it("quem não está logado é avisado de que os perfis ficam só neste navegador", async () => {
    fakeProfilesApi();
    renderForm();
    expect(await screen.findByText(/ficam salvos só neste navegador/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Entrar com o Google" })).toBeTruthy();
  });
});
