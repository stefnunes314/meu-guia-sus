import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api/client";
import { AGE_GROUPS, BONDS, type NewProfileInput } from "../api/types";
import { useAuth } from "../context/AuthContext";
import { useSession } from "../context/SessionContext";
import { btnPrimary, btnSecondary, inputCls } from "./ui";

const CEP = /^\d{5}-?\d{3}$/;

/** Cria um perfil (a própria pessoa ou alguém da família). Pede só o mínimo: apelido, faixa etária e bairro. */
export function ProfileForm() {
  const { profiles, profileCreated, cancelCreatingProfile } = useSession();
  const { status, openLogin } = useAuth();
  const first = profiles.length === 0;
  const hasTitular = profiles.some((p) => p.relation === "TITULAR");

  const [relation, setRelation] = useState<"TITULAR" | "DEPENDENTE">(hasTitular ? "DEPENDENTE" : "TITULAR");
  const [name, setName] = useState("");
  const [bond, setBond] = useState<string>(BONDS[0]);
  const [ageGroup, setAgeGroup] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [cep, setCep] = useState("");
  // Se a lista de perfis chegar depois da primeira renderização e já houver titular, não deixa 'Para mim' marcado.
  useEffect(() => { if (hasTitular) setRelation("DEPENDENTE"); }, [hasTitular]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("Escreva um nome ou apelido.");
    if (!ageGroup) return setError("Escolha a faixa de idade.");
    if (neighborhood.trim().length < 2) return setError("Informe o bairro.");
    if (cep.trim() && !CEP.test(cep.trim())) return setError("Confira o CEP: são 8 números.");

    const input: NewProfileInput = {
      name: name.trim(),
      relation,
      ageGroup: ageGroup as NewProfileInput["ageGroup"],
      neighborhood: neighborhood.trim(),
      ...(relation === "DEPENDENTE" ? { bond } : {}),
      ...(cep.trim() ? { cep: cep.trim() } : {}),
    };
    setBusy(true);
    try {
      const { profile } = await api.createProfile(input);
      await profileCreated(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não consegui criar o perfil agora. Tente de novo.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 p-4" aria-label="Novo perfil">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{first ? "Antes de conversar, crie um perfil" : "Novo perfil"}</h2>
        <p className="mt-1 text-sm text-slate-600">
          {first ? "É rápido. Depois você pode cadastrar outras pessoas da família." : "Cadastre mais uma pessoa da família."}
        </p>
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium text-slate-700">Para quem é?</legend>
        <label className={`flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 ${hasTitular ? "opacity-50" : ""}`}>
          <input type="radio" name="relation" checked={relation === "TITULAR"} disabled={hasTitular} onChange={() => setRelation("TITULAR")} />
          Para mim{hasTitular && <span className="text-xs text-slate-500"> (você já tem esse perfil)</span>}
        </label>
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3">
          <input type="radio" name="relation" checked={relation === "DEPENDENTE"} onChange={() => setRelation("DEPENDENTE")} />
          Para alguém da família
        </label>
      </fieldset>

      <div>
        <label htmlFor="pf-name" className="mb-1 block text-sm font-medium text-slate-700">Nome ou apelido</label>
        <input id="pf-name" className={inputCls} value={name} maxLength={40} autoComplete="off" placeholder="Ex.: Dona Lúcia" onChange={(e) => setName(e.target.value)} />
      </div>

      {relation === "DEPENDENTE" && (
        <div>
          <label htmlFor="pf-bond" className="mb-1 block text-sm font-medium text-slate-700">Quem é para você?</label>
          <select id="pf-bond" className={inputCls} value={bond} onChange={(e) => setBond(e.target.value)}>
            {BONDS.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </div>
      )}

      <div>
        <label htmlFor="pf-age" className="mb-1 block text-sm font-medium text-slate-700">Faixa de idade</label>
        <select id="pf-age" className={inputCls} value={ageGroup} onChange={(e) => setAgeGroup(e.target.value)}>
          <option value="">Escolha...</option>
          {AGE_GROUPS.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>

      <div>
        <label htmlFor="pf-nb" className="mb-1 block text-sm font-medium text-slate-700">Bairro</label>
        <input id="pf-nb" className={inputCls} value={neighborhood} maxLength={60} placeholder="Ex.: Rio do Ouro" onChange={(e) => setNeighborhood(e.target.value)} />
      </div>

      <div>
        <label htmlFor="pf-cep" className="mb-1 block text-sm font-medium text-slate-700">CEP <span className="font-normal text-slate-500">(opcional)</span></label>
        <input id="pf-cep" className={inputCls} value={cep} inputMode="numeric" maxLength={9} placeholder="24753-000" onChange={(e) => setCep(e.target.value)} />
      </div>

      <p className="text-xs leading-relaxed text-slate-500">
        Use só um nome ou apelido. Não pedimos CPF nem dados de saúde neste cadastro.
      </p>

      {status === "anon" && (
        <p className="rounded-xl bg-teal-50 px-3 py-2 text-xs leading-relaxed text-teal-900">
          Sem login, seus perfis ficam salvos só neste navegador.{" "}
          <button type="button" className="font-semibold underline" onClick={() => openLogin("Entre com o Google para guardar seus perfis e abrir em outro aparelho.")}>
            Entrar com o Google
          </button>{" "}
          para guardá-los na sua conta.
        </p>
      )}

      {error && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{error}</p>}

      <div className="flex gap-2">
        <button type="submit" className={`${btnPrimary} flex-1`} disabled={busy}>{busy ? "Criando..." : "Criar perfil"}</button>
        {!first && <button type="button" className={btnSecondary} onClick={cancelCreatingProfile} disabled={busy}>Cancelar</button>}
      </div>
    </form>
  );
}
