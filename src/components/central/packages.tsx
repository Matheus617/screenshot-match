import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Package, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { savePackage } from "@/lib/central.functions";

type PlatformData = Awaited<ReturnType<typeof import("@/lib/central.functions").getPlatform>>;
type Pkg = PlatformData["packages"][number];
const brl = (v: number) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function PackagesSection({ data }: { data: PlatformData }) {
  const save = useServerFn(savePackage);
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Pkg | null | undefined>(undefined);
  const [mods, setMods] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const open = (p: Pkg | null) => {
    setMods(p?.modules ?? data.modules.filter((m) => m.category === "core").map((m) => m.key));
    setError("");
    setEditing(p);
  };
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await save({ data: { ...(editing ? { id: editing.id } : {}), name: String(f.get("name")), description: String(f.get("description")), setup_amount: Number(f.get("setup_amount")), monthly_amount: Number(f.get("monthly_amount")), modules: mods, active: f.get("active") === "on" } });
      setEditing(undefined);
      await qc.invalidateQueries({ queryKey: ["platform"] });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mb-8">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-center mb-3">
        <div className="min-w-0">
          <h2 className="font-semibold text-lg">Pacotes comerciais</h2>
          <p className="text-sm text-muted-foreground">Modelos de contratação para preencher rapidamente o cadastro de empresas.</p>
        </div>
        <Button onClick={() => open(null)}><Plus />Novo pacote</Button>
      </div>
      {!data.packages.length ? (
        <p className="text-sm text-muted-foreground rounded-lg border p-4">Nenhum pacote cadastrado.</p>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.packages.map((p) => (
            <button key={p.id} type="button" onClick={() => open(p)} className="text-left rounded-lg border bg-card p-4 hover:border-primary">
              <div className="flex items-center gap-2"><Package className="size-4 text-primary shrink-0" /><span className="font-semibold truncate">{p.name}</span>{!p.active && <span className="text-xs text-muted-foreground">(inativo)</span>}</div>
              <p className="text-sm mt-2">{brl(p.setup_amount)} setup · {brl(p.monthly_amount)}/mês</p>
              <p className="text-xs text-muted-foreground mt-1">{p.modules.length} módulos</p>
            </button>
          ))}
        </div>
      )}
      <Dialog open={editing !== undefined} onOpenChange={(o) => !o && setEditing(undefined)}>
        <DialogContent className="sm:max-w-[620px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar pacote" : "Novo pacote"}</DialogTitle>
            <DialogDescription>Alterar um pacote não muda empresas já cadastradas.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <label className="form-label">Nome<Input name="name" required minLength={2} defaultValue={editing?.name} /></label>
            <label className="form-label">Descrição<Input name="description" defaultValue={editing?.description} /></label>
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="form-label">Implementação (R$)<Input name="setup_amount" type="number" step="0.01" min={0} required defaultValue={editing?.setup_amount ?? 0} /></label>
              <label className="form-label">Mensalidade (R$)<Input name="monthly_amount" type="number" step="0.01" min={0} required defaultValue={editing?.monthly_amount ?? 0} /></label>
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              {data.modules.map((m) => (
                <label key={m.key} className="flex items-center gap-2 p-2 border rounded-md text-sm">
                  <input type="checkbox" className="accent-primary size-4" checked={mods.includes(m.key)} onChange={(e) => setMods(e.target.checked ? [...mods, m.key] : mods.filter((k) => k !== m.key))} />
                  {m.name}
                </label>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" className="accent-primary size-4" defaultChecked={editing?.active ?? true} />Disponível para novos cadastros</label>
            {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
            <Button type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar pacote"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

/** Aplica um pacote ao formulário de empresa: módulos e valores, ainda editáveis. */
export function PackagePicker({ data, apply }: { data: PlatformData; apply: (p: Pkg) => void }) {
  const active = data.packages.filter((p) => p.active);
  if (!active.length) return null;
  return (
    <label className="form-label sm:col-span-2">
      Aplicar pacote comercial
      <select className="form-select" defaultValue="" onChange={(e) => { const p = active.find((x) => x.id === e.target.value); if (p) apply(p); }}>
        <option value="">Selecione para preencher valores e módulos</option>
        {active.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label>
  );
}
