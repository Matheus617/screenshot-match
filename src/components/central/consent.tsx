import { useState, type FormEvent } from "react";
import { queryOptions, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FileCheck2, Plus, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty } from "@/components/central/platform";
import { WorkspaceShell, workspaceOptions } from "@/components/central/workspace";
import { getClientConsents, getConsentTerms, recordConsent, saveConsentTerm, setConsentTermActive } from "@/lib/consent.functions";
import { consentMethods, currentConsents } from "@/lib/consent.schemas";

export const consentOptions = (tenant_id: string) =>
  queryOptions({ queryKey: ["consent", tenant_id], queryFn: () => getConsentTerms({ data: { tenant_id } }) });
const fmt = (d: string) => new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
const methodLabel = (m: string) => consentMethods.find((x) => x.value === m)?.label ?? m;

export function ConsentPage() {
  const { data: w } = useSuspenseQuery(workspaceOptions);
  const t = w.memberships.find((m) => m.active && m.tenants?.status === "active")?.tenant_id;
  if (!t)
    return (
      <WorkspaceShell workspace={w}>
        <Empty icon={ShieldCheck} title="Nenhuma empresa vinculada" text="Os termos ficam disponíveis dentro do ambiente de cada empresa." />
      </WorkspaceShell>
    );
  return <Consent tenant={t} />;
}

type TermsData = Awaited<ReturnType<typeof getConsentTerms>>;
type Term = TermsData["terms"][number];

function Consent({ tenant }: { tenant: string }) {
  const { data: w } = useSuspenseQuery(workspaceOptions);
  const { data } = useSuspenseQuery(consentOptions(tenant));
  const [tab, setTab] = useState<"clients" | "terms">("clients");
  return (
    <WorkspaceShell workspace={w} section="Privacidade e LGPD">
      <div className="page-heading">
        <div>
          <h1>Privacidade e LGPD</h1>
          <p>Termos da sua empresa e o registro de aceite ou revogação de cada cliente.</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 mb-5">
        <Button aria-pressed={tab === "clients"} variant={tab === "clients" ? "default" : "outline"} onClick={() => setTab("clients")}>Consentimentos dos clientes</Button>
        <Button aria-pressed={tab === "terms"} variant={tab === "terms" ? "default" : "outline"} onClick={() => setTab("terms")}>Termos</Button>
      </div>
      {tab === "terms" ? <Terms tenant={tenant} data={data} /> : <ClientConsents tenant={tenant} data={data} />}
    </WorkspaceShell>
  );
}

function Terms({ tenant, data }: { tenant: string; data: TermsData }) {
  const save = useServerFn(saveConsentTerm);
  const toggle = useServerFn(setConsentTermActive);
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Term | null | undefined>(undefined);
  const [showOld, setShowOld] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const latest = [...currentConsents(data.terms.map((t) => ({ ...t, status: "", recorded_at: `${String(t.version).padStart(6, "0")}` }))).values()];
  const refresh = () => qc.invalidateQueries({ queryKey: ["consent", tenant] });
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await save({ data: { tenant_id: tenant, ...(editing ? { term_key: editing.term_key } : {}), title: String(f.get("title")), body: String(f.get("body")) } });
      setEditing(undefined);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-start mb-4">
        <p className="text-sm text-muted-foreground min-w-0">
          O texto dos termos é de responsabilidade da sua empresa. Ao alterar um termo, uma nova versão é criada e os aceites anteriores continuam ligados ao texto que foi aceito.
        </p>
        {data.isManager && <Button onClick={() => setEditing(null)}><Plus />Novo termo</Button>}
      </div>
      {!latest.length ? (
        <Empty icon={FileCheck2} title="Nenhum termo cadastrado" text={data.isManager ? "Cadastre o primeiro termo de consentimento da sua empresa." : "O proprietário ou administrador ainda não cadastrou termos."} />
      ) : (
        <ul className="space-y-3">
          {latest.map((t) => (
            <li key={t.id} className="rounded-lg border bg-card p-4">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:flex sm:items-center">
                <div className="min-w-0 sm:flex-1">
                  <h3 className="font-semibold truncate">{t.title}</h3>
                  <p className="text-xs text-muted-foreground">Versão {t.version} · {fmt(t.created_at)} · {t.active ? "Vigente" : "Desativado"}</p>
                </div>
                {data.isManager && (
                  <div className="flex gap-2 shrink-0">
                    <Button size="sm" variant="outline" onClick={() => setEditing(t)}>Nova versão</Button>
                    <Button size="sm" variant="ghost" onClick={async () => { await toggle({ data: { tenant_id: tenant, id: t.id, active: !t.active } }); await refresh(); }}>
                      {t.active ? "Desativar" : "Reativar"}
                    </Button>
                  </div>
                )}
              </div>
              <p className="mt-3 text-sm whitespace-pre-wrap line-clamp-4">{t.body}</p>
            </li>
          ))}
        </ul>
      )}
      {data.terms.length > latest.length && (
        <div className="mt-5">
          <Button variant="ghost" size="sm" onClick={() => setShowOld(!showOld)}>{showOld ? "Ocultar versões anteriores" : "Ver versões anteriores"}</Button>
          {showOld && (
            <ul className="mt-2 space-y-2 text-sm">
              {data.terms.filter((t) => !latest.some((l) => l.id === t.id)).map((t) => (
                <li key={t.id} className="rounded-lg border bg-card p-3">
                  <strong>{t.title}</strong> — versão {t.version} ({fmt(t.created_at)})
                  <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{t.body}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <Dialog open={editing !== undefined} onOpenChange={(o) => !o && setEditing(undefined)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Nova versão do termo" : "Novo termo"}</DialogTitle>
            <DialogDescription>{editing ? "A versão atual será substituída; aceites já registrados não mudam." : "Escreva o texto que o cliente vai aceitar."}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <label className="form-label">Título<Input name="title" required minLength={3} defaultValue={editing?.title} /></label>
            <label className="form-label">Texto do termo
              <textarea name="body" required minLength={11} rows={12} className="form-select min-h-48 w-full" defaultValue={editing?.body} />
            </label>
            {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
            <Button type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar termo"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function ClientConsents({ tenant, data }: { tenant: string; data: TermsData }) {
  const [client, setClient] = useState("");
  const [search, setSearch] = useState("");
  const list = data.clients.filter((c) => `${c.name} ${c.phone}`.toLowerCase().includes(search.toLowerCase())).slice(0, 50);
  return (
    <div className="grid gap-5 md:grid-cols-[18rem_minmax(0,1fr)]">
      <div className="space-y-2">
        <Input aria-label="Buscar cliente" placeholder="Buscar cliente" value={search} onChange={(e) => setSearch(e.target.value)} />
        {!list.length && <p className="text-sm text-muted-foreground">Nenhum cliente encontrado.</p>}
        <ul className="space-y-1 max-h-[28rem] overflow-auto">
          {list.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setClient(c.id)} className={`w-full text-left rounded-md px-3 py-2 text-sm ${client === c.id ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
                <span className="block truncate font-medium">{c.name}</span>
                <span className="block text-xs opacity-75">{c.phone}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {client ? <ClientPanel key={client} tenant={tenant} client={client} name={data.clients.find((c) => c.id === client)?.name ?? ""} terms={data.terms} /> : (
        <Empty icon={FileCheck2} title="Selecione um cliente" text="Veja a situação de cada termo e registre aceites ou revogações." />
      )}
    </div>
  );
}

function ClientPanel({ tenant, client, name, terms }: { tenant: string; client: string; name: string; terms: Term[] }) {
  const q = useQuery({ queryKey: ["consent", tenant, client], queryFn: () => getClientConsents({ data: { tenant_id: tenant, client_id: client } }) });
  const record = useServerFn(recordConsent);
  const qc = useQueryClient();
  const [acting, setActing] = useState<{ term: Term; status: "granted" | "revoked" } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const rows = q.data ?? [];
  const current = currentConsents(rows);
  const active = terms.filter((t) => t.active);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acting) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await record({ data: { tenant_id: tenant, client_id: client, term_id: acting.term.id, status: acting.status, method: String(f.get("method")) as "presencial", notes: String(f.get("notes") ?? "") } });
      setActing(null);
      await qc.invalidateQueries({ queryKey: ["consent", tenant, client] });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível registrar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="min-w-0 space-y-5">
      <h2 className="text-lg font-semibold truncate">{name}</h2>
      {q.isError && <p role="alert" className="text-destructive">Não foi possível carregar os consentimentos.</p>}
      {!active.length && <p className="text-sm text-muted-foreground">Não há termos vigentes. Cadastre um termo na aba Termos.</p>}
      <ul className="space-y-3">
        {active.map((t) => {
          const c = current.get(t.term_key);
          const granted = c?.status === "granted";
          const outdated = granted && c.term_version !== t.version;
          return (
            <li key={t.id} className="rounded-lg border bg-card p-4 grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:flex sm:items-center">
              <div className="min-w-0 sm:flex-1">
                <h3 className="font-medium truncate">{t.title}</h3>
                <p className={`text-sm ${granted && !outdated ? "text-success" : c ? "text-warning" : "text-muted-foreground"}`}>
                  {!c ? "Sem registro" : granted ? (outdated ? `Aceito na versão ${c.term_version} — há versão nova` : `Aceito em ${fmt(c.recorded_at)}`) : `Revogado em ${fmt(c.recorded_at)}`}
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                {(!granted || outdated) && <Button size="sm" onClick={() => setActing({ term: t, status: "granted" })}>Registrar aceite</Button>}
                {granted && <Button size="sm" variant="outline" onClick={() => setActing({ term: t, status: "revoked" })}>Revogar</Button>}
              </div>
            </li>
          );
        })}
      </ul>
      <div>
        <h3 className="font-semibold mb-2">Histórico</h3>
        {!rows.length ? <p className="text-sm text-muted-foreground">Nenhum registro ainda.</p> : (
          <ul className="space-y-2 text-sm">
            {rows.map((r) => (
              <li key={r.id} className="rounded-lg border bg-card p-3">
                <strong>{r.status === "granted" ? "Aceite" : "Revogação"}</strong> — {r.term_title} (versão {r.term_version}) · {methodLabel(r.method)} · {fmt(r.recorded_at)} · por {r.recorded_by_name}
                {r.notes && <p className="text-muted-foreground mt-1">{r.notes}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
      <Dialog open={!!acting} onOpenChange={(o) => !o && setActing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{acting?.status === "granted" ? "Registrar aceite" : "Registrar revogação"}</DialogTitle>
            <DialogDescription>{acting?.term.title} — versão {acting?.term.version}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            {acting?.status === "granted" && <div className="max-h-56 overflow-auto rounded-md border p-3 text-sm whitespace-pre-wrap">{acting.term.body}</div>}
            <label className="form-label">Forma de coleta
              <select name="method" className="form-select w-full" defaultValue="presencial">
                {consentMethods.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </label>
            <label className="form-label">Observação (opcional)<Input name="notes" maxLength={1000} /></label>
            {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
            <Button type="submit" disabled={busy}>{busy ? "Registrando…" : "Confirmar registro"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
