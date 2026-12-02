import { useState, type FormEvent } from "react";
import { queryOptions, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDown, ArrowUp, Building2, FileText, Lock, Pencil, Plus, Search, Stethoscope, Trash2, Upload } from "lucide-react";
import { WorkspaceShell, workspaceOptions } from "./workspace";
import { Empty } from "./platform";
import {
  getClinical,
  getDocumentUrl,
  getRecord,
  saveClinicalEntry,
  saveResponse,
  saveTemplate,
  setOwnClinicalAccess,
  uploadClinicalDocument,
} from "@/lib/clinical.functions";
import {
  choiceTypes,
  entrySchema,
  fileProblem,
  missingAnswers,
  questionTypes,
  templateSchema,
  type Answer,
  type Question,
  type QuestionType,
} from "@/lib/clinical.schemas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const clinicalOptions = (tenant_id: string) =>
  queryOptions({ queryKey: ["clinical", tenant_id], queryFn: () => getClinical({ data: { tenant_id } }) });
type ClinicalData = Awaited<ReturnType<typeof getClinical>>;
type RecordData = Awaited<ReturnType<typeof getRecord>>;
const today = () => new Date().toLocaleDateString("en-CA");
const date = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString("pt-BR");
const errorText = (err: unknown) => (err instanceof Error && !err.message.startsWith("[") ? err.message : "Confira os campos obrigatórios.");
const textarea = "min-h-24 rounded-md border border-input bg-background p-3 text-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";

export function ClinicalPage() {
  const { data: w } = useSuspenseQuery(workspaceOptions);
  const memberships = w.memberships.filter((m) => m.active && m.tenants?.status === "active");
  const [selected, setSelected] = useState("");
  const tenant = memberships.find((m) => m.tenant_id === selected)?.tenant_id ?? memberships[0]?.tenant_id;
  return (
    <WorkspaceShell workspace={w} section="Prontuários">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Módulo clínico</div>
          <h1>Prontuários</h1>
        </div>
        {memberships.length > 1 && (
          <select aria-label="Empresa" className="form-select max-w-xs" value={tenant} onChange={(e) => setSelected(e.target.value)}>
            {memberships.map((m) => <option key={m.tenant_id} value={m.tenant_id}>{m.tenants?.name}</option>)}
          </select>
        )}
      </div>
      {tenant ? <ClinicalBoard key={tenant} tenant={tenant} /> : <Empty icon={Building2} title="Nenhuma empresa vinculada" text="Os prontuários pertencem ao ambiente de cada empresa." />}
    </WorkspaceShell>
  );
}

function OwnerOptIn({ tenant }: { tenant: string }) {
  const set = useServerFn(setOwnClinicalAccess);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="metric max-w-2xl">
      <Lock className="text-primary mb-3" />
      <h2 className="text-lg font-semibold">Autorização clínica necessária</h2>
      <p className="text-sm text-muted-foreground mt-2">
        Dados clínicos são sensíveis e ninguém recebe acesso automaticamente, nem o proprietário. Ao ativar, você passa a consultar e registrar prontuários de todas as unidades, e cada abertura fica registrada na auditoria. Para liberar outros funcionários, use a permissão "Módulo clínico" em Equipe.
      </p>
      {error && <p role="alert" className="text-sm text-destructive mt-3">{error}</p>}
      <Button
        className="mt-5"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await set({ data: { tenant_id: tenant, allowed: true } });
            await qc.invalidateQueries({ queryKey: ["clinical", tenant] });
          } catch (err) {
            setError(errorText(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        Ativar minha autorização clínica
      </Button>
    </div>
  );
}

function ClinicalBoard({ tenant }: { tenant: string }) {
  const { data } = useSuspenseQuery(clinicalOptions(tenant));
  const [tab, setTab] = useState<"records" | "templates">("records");
  if (!data.allowed)
    return data.enabled && data.isOwner ? (
      <OwnerOptIn tenant={tenant} />
    ) : (
      <Empty icon={Lock} title="Prontuários indisponíveis" text="O módulo clínico não está contratado ou você não tem autorização clínica. Consulte o responsável pela empresa." />
    );
  return (
    <>
      <div role="tablist" className="flex gap-2 mb-5">
        <Button role="tab" aria-selected={tab === "records"} variant={tab === "records" ? "default" : "outline"} onClick={() => setTab("records")}>Prontuários</Button>
        <Button role="tab" aria-selected={tab === "templates"} variant={tab === "templates" ? "default" : "outline"} onClick={() => setTab("templates")}>Modelos de anamnese</Button>
      </div>
      {tab === "records" ? <Records tenant={tenant} data={data} /> : <Templates tenant={tenant} data={data} />}
    </>
  );
}

function Records({ tenant, data }: { tenant: string; data: ClinicalData }) {
  const [search, setSearch] = useState("");
  const [client, setClient] = useState<string | null>(null);
  const list = data.clients.filter((c) => c.name.toLowerCase().includes(search.toLowerCase())).slice(0, 50);
  if (client) {
    const name = data.clients.find((c) => c.id === client)?.name ?? "Cliente";
    return <RecordView tenant={tenant} data={data} client={client} name={name} back={() => setClient(null)} />;
  }
  return (
    <>
      <div className="relative mb-5 max-w-xl">
        <Search className="absolute left-3 top-3 text-muted-foreground" size={16} />
        <Input className="pl-9" placeholder="Buscar cliente ou paciente" aria-label="Buscar cliente ou paciente" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {list.length ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Cliente / paciente</th><th /></tr></thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.id}>
                  <td className="font-medium">{c.name}</td>
                  <td className="text-right"><Button variant="outline" size="sm" onClick={() => setClient(c.id)}>Abrir prontuário</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty icon={Stethoscope} title="Nenhum cliente encontrado" text="Os prontuários são abertos a partir dos clientes cadastrados." />
      )}
    </>
  );
}

function RecordView({ tenant, data, client, name, back }: { tenant: string; data: ClinicalData; client: string; name: string; back: () => void }) {
  const fetchRecord = useServerFn(getRecord);
  const record = useQuery({ queryKey: ["clinical-record", tenant, client], queryFn: () => fetchRecord({ data: { tenant_id: tenant, client_id: client } }) });
  const [tab, setTab] = useState<"history" | "anamnesis" | "sessions" | "files">("anamnesis");
  const writable = data.branches.filter((b) => b.write && b.active);
  const branchName = (id: string) => data.branches.find((b) => b.id === id)?.name ?? "Unidade restrita";
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="min-w-0">
          <Button variant="ghost" size="sm" onClick={back}>← Voltar</Button>
          <h2 className="text-xl font-semibold truncate">{name}</h2>
        </div>
      </div>
      <div role="tablist" className="flex flex-wrap gap-2 mb-5">
        {([["anamnesis", "Anamneses"], ["sessions", "Sessões e observações"], ["files", "Documentos e exames"], ["history", "Atendimentos"]] as const).map(([k, l]) => (
          <Button key={k} role="tab" size="sm" aria-selected={tab === k} variant={tab === k ? "default" : "outline"} onClick={() => setTab(k)}>{l}</Button>
        ))}
      </div>
      {record.isPending ? (
        <p className="text-sm text-muted-foreground">Carregando prontuário…</p>
      ) : record.error || !record.data ? (
        <p role="alert" className="text-sm text-destructive">{errorText(record.error)}</p>
      ) : tab === "anamnesis" ? (
        <Anamneses tenant={tenant} data={data} client={client} record={record.data} writable={writable} branchName={branchName} />
      ) : tab === "sessions" ? (
        <Sessions tenant={tenant} data={data} client={client} record={record.data} writable={writable} branchName={branchName} />
      ) : tab === "files" ? (
        <Files tenant={tenant} client={client} record={record.data} writable={writable} branchName={branchName} />
      ) : record.data.visits.length ? (
        <ul className="grid gap-2">
          {record.data.visits.map((v) => (
            <li key={v.id} className="rounded-md border p-3 text-sm">
              <div className="font-medium">{new Date(v.starts_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · {v.service_name}</div>
              <div className="text-muted-foreground">{v.professional_name} · {branchName(v.branch_id)}</div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon={FileText} title="Sem atendimentos visíveis" text="Os atendimentos aparecem aqui conforme seu acesso à agenda." />
      )}
    </>
  );
}

type Branch = ClinicalData["branches"][number];
type SectionProps = { tenant: string; data: ClinicalData; client: string; record: RecordData; writable: Branch[]; branchName: (id: string) => string };

function formatAnswer(q: Question, v: Answer | undefined) {
  if (v === undefined || v === null || v === "") return "—";
  if (typeof v === "boolean") return v ? (q.type === "checkbox" ? "Marcado" : "Sim") : q.type === "checkbox" ? "Não marcado" : "Não";
  if (Array.isArray(v)) return v.join(", ") || "—";
  if (q.type === "date" && typeof v === "string") return date(v);
  return String(v);
}

function Anamneses({ tenant, data, client, record, writable, branchName }: SectionProps) {
  const [filling, setFilling] = useState<{ previous?: RecordData["responses"][number] } | null>(null);
  const [showOld, setShowOld] = useState(false);
  const replaced = new Set(record.responses.map((r) => r.previous_id).filter(Boolean));
  const list = record.responses.filter((r) => showOld || !replaced.has(r.id));
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        {writable.length > 0 && data.templates.some((t) => t.active) && <Button onClick={() => setFilling({})}><Plus /> Aplicar anamnese</Button>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showOld} onChange={(e) => setShowOld(e.target.checked)} /> Mostrar versões anteriores</label>
      </div>
      {list.length ? (
        <div className="grid gap-4">
          {list.map((r) => (
            <article key={r.id} className="rounded-lg border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                <div className="min-w-0">
                  <h3 className="font-semibold">{r.template_name} <span className="text-xs text-muted-foreground font-normal">versão {r.version}{replaced.has(r.id) ? " · substituída" : ""}</span></h3>
                  <p className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString("pt-BR")} · {branchName(r.branch_id)}{r.professional_id ? ` · ${data.professionals.find((p) => p.id === r.professional_id)?.name ?? ""}` : ""}</p>
                </div>
                {!replaced.has(r.id) && writable.some((b) => b.id === r.branch_id) && (
                  <Button size="sm" variant="outline" onClick={() => setFilling({ previous: r })}><Pencil /> Corrigir</Button>
                )}
              </div>
              <dl className="grid gap-2 text-sm">
                {r.questions.map((q) => (
                  <div key={q.id} className="grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-1">
                    <dt className="text-muted-foreground">{q.label}</dt>
                    <dd>{formatAnswer(q, r.answers[q.id])}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
      ) : (
        <Empty icon={FileText} title="Nenhuma anamnese aplicada" text="Aplique um modelo de anamnese durante o atendimento." />
      )}
      {filling && <AnamnesisForm tenant={tenant} data={data} client={client} record={record} writable={writable} previous={filling.previous} close={() => setFilling(null)} />}
    </>
  );
}

function AnswerField({ q, value, set }: { q: Question; value: Answer | undefined; set: (v: Answer) => void }) {
  const label = <span>{q.label}{q.required && <span className="text-destructive"> *</span>}</span>;
  if (q.type === "yes_no")
    return (
      <fieldset className="grid gap-1 text-sm"><legend className="form-label">{label}</legend>
        <div className="flex gap-4">
          {[true, false].map((v) => <label key={String(v)} className="flex items-center gap-2"><input type="radio" name={q.id} checked={value === v} onChange={() => set(v)} /> {v ? "Sim" : "Não"}</label>)}
        </div>
      </fieldset>
    );
  if (q.type === "checkbox") return <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value === true} onChange={(e) => set(e.target.checked)} /> {label}</label>;
  if (q.type === "single")
    return (
      <label className="form-label">{label}
        <select className="form-select" value={typeof value === "string" ? value : ""} onChange={(e) => set(e.target.value || null)}>
          <option value="">Selecione</option>
          {q.options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      </label>
    );
  if (q.type === "multiple") {
    const cur = Array.isArray(value) ? value : [];
    return (
      <fieldset className="grid gap-1 text-sm"><legend className="form-label">{label}</legend>
        {q.options.map((o) => (
          <label key={o} className="flex items-center gap-2"><input type="checkbox" checked={cur.includes(o)} onChange={(e) => set(e.target.checked ? [...cur, o] : cur.filter((x) => x !== o))} /> {o}</label>
        ))}
      </fieldset>
    );
  }
  if (q.type === "long_text") return <label className="form-label">{label}<textarea className={textarea} value={typeof value === "string" ? value : ""} onChange={(e) => set(e.target.value)} /></label>;
  return (
    <label className="form-label">{label}
      <Input
        type={q.type === "number" ? "number" : q.type === "date" ? "date" : "text"}
        step="any"
        value={value === null || value === undefined ? "" : String(value)}
        onChange={(e) => set(q.type === "number" ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value)}
      />
    </label>
  );
}

function AnamnesisForm({ tenant, data, client, record, writable, previous, close }: Omit<SectionProps, "branchName"> & { previous: RecordData["responses"][number] | undefined; close: () => void }) {
  const save = useServerFn(saveResponse);
  const qc = useQueryClient();
  const active = data.templates.filter((t) => t.active);
  const [templateId, setTemplateId] = useState(previous?.template_id ?? active[0]?.id ?? "");
  const [branch, setBranch] = useState(previous?.branch_id ?? writable[0]?.id ?? "");
  const [visit, setVisit] = useState("");
  const [answers, setAnswers] = useState<Record<string, Answer>>(previous?.answers ?? {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const questions = previous?.questions ?? active.find((t) => t.id === templateId)?.questions ?? [];
  const visits = record.visits.filter((v) => v.branch_id === branch && v.status !== "cancelled");
  async function submit(e: FormEvent) {
    e.preventDefault();
    const missing = missingAnswers(questions, answers);
    if (missing.length) return setError(`Responda: ${missing.join(", ")}`);
    setBusy(true);
    setError("");
    try {
      await save({ data: { tenant_id: tenant, branch_id: branch, client_id: client, template_id: templateId, appointment_id: previous ? null : visit || null, previous_id: previous?.id ?? null, answers } });
      await qc.invalidateQueries({ queryKey: ["clinical-record", tenant, client] });
      close();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !busy) close(); }}>
      <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{previous ? `Corrigir anamnese (nova versão ${previous.version + 1})` : "Aplicar anamnese"}</DialogTitle>
          <DialogDescription>{previous ? "A versão atual será preservada no histórico." : "As respostas ficam vinculadas ao cliente, à visita e ao profissional."}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          {!previous && (
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="form-label">Modelo
                <select className="form-select" value={templateId} onChange={(e) => { setTemplateId(e.target.value); setAnswers({}); }}>
                  {active.map((t) => <option key={t.id} value={t.id}>{t.name}{t.specialty ? ` · ${t.specialty}` : ""}</option>)}
                </select>
              </label>
              <label className="form-label">Unidade
                <select className="form-select" value={branch} onChange={(e) => { setBranch(e.target.value); setVisit(""); }}>
                  {writable.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </label>
              <label className="form-label">Visita
                <select className="form-select" value={visit} onChange={(e) => setVisit(e.target.value)}>
                  <option value="">Sem visita vinculada</option>
                  {visits.map((v) => <option key={v.id} value={v.id}>{new Date(v.starts_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · {v.service_name}</option>)}
                </select>
              </label>
            </div>
          )}
          {questions.map((q) => <AnswerField key={q.id} q={q} value={answers[q.id]} set={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))} />)}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancelar</Button>
            <Button type="submit" disabled={busy || !questions.length}>Salvar</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Sessions({ tenant, data, client, record, writable, branchName }: SectionProps) {
  const [editing, setEditing] = useState<string | null | undefined>();
  const proName = (id: string | null) => data.professionals.find((p) => p.id === id)?.name ?? "";
  return (
    <>
      {writable.length > 0 && <Button className="mb-4" onClick={() => setEditing(null)}><Plus /> Novo registro</Button>}
      {record.entries.length ? (
        <div className="grid gap-3">
          {record.entries.map((e) => (
            <article key={e.id} className="rounded-lg border p-4 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-semibold">{e.kind === "session" ? `Sessão${e.session_number ? ` nº ${e.session_number}` : ""}` : "Observação clínica"} · {date(e.entry_date)}</h3>
                  <p className="text-xs text-muted-foreground">{[proName(e.professional_id), branchName(e.branch_id)].filter(Boolean).join(" · ")}</p>
                </div>
                {writable.some((b) => b.id === e.branch_id) && <Button size="icon" variant="ghost" aria-label="Editar registro" onClick={() => setEditing(e.id)}><Pencil /></Button>}
              </div>
              <p className="mt-2 whitespace-pre-wrap">{e.description}</p>
              {e.notes && <p className="mt-2 text-muted-foreground whitespace-pre-wrap">{e.notes}</p>}
            </article>
          ))}
        </div>
      ) : (
        <Empty icon={FileText} title="Nenhum registro" text="Registre relatórios de sessão e observações clínicas." />
      )}
      {editing !== undefined && <EntryEditor tenant={tenant} data={data} client={client} row={record.entries.find((e) => e.id === editing)} writable={writable} close={() => setEditing(undefined)} />}
    </>
  );
}

function EntryEditor({ tenant, data, client, row, writable, close }: { tenant: string; data: ClinicalData; client: string; row: RecordData["entries"][number] | undefined; writable: Branch[]; close: () => void }) {
  const save = useServerFn(saveClinicalEntry);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [branch, setBranch] = useState(row?.branch_id ?? writable[0]?.id ?? "");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "");
    setBusy(true);
    setError("");
    try {
      await save({ data: entrySchema.parse({ ...(row ? { id: row.id } : {}), tenant_id: tenant, client_id: client, branch_id: branch, kind: text("kind"), entry_date: text("entry_date"), professional_id: text("professional_id") || null, session_number: text("session_number") || null, description: text("description"), notes: text("notes") }) });
      await qc.invalidateQueries({ queryKey: ["clinical-record", tenant, client] });
      close();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !busy) close(); }}>
      <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{row ? "Editar registro" : "Novo registro clínico"}</DialogTitle>
          <DialogDescription>A autoria e as alterações ficam registradas.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="form-label">Tipo
              <select name="kind" className="form-select" defaultValue={row?.kind ?? "session"}>
                <option value="session">Relatório de sessão</option>
                <option value="note">Observação clínica</option>
              </select>
            </label>
            <label className="form-label">Unidade
              <select className="form-select" value={branch} onChange={(e) => setBranch(e.target.value)}>
                {writable.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </label>
            <label className="form-label">Data<Input name="entry_date" type="date" required defaultValue={row?.entry_date ?? today()} /></label>
            <label className="form-label">Profissional
              <select name="professional_id" className="form-select" defaultValue={row?.professional_id ?? ""}>
                <option value="">Não informado</option>
                {data.professionals.filter((p) => p.branch_id === branch || p.id === row?.professional_id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label className="form-label">Número da sessão<Input name="session_number" type="number" min={1} defaultValue={row?.session_number ?? ""} /></label>
          </div>
          <label className="form-label">Texto descritivo<textarea name="description" required className={textarea} defaultValue={row?.description} /></label>
          <label className="form-label">Observações<textarea name="notes" className={textarea} defaultValue={row?.notes} /></label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancelar</Button>
            <Button type="submit" disabled={busy}>Salvar</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Files({ tenant, client, record, writable, branchName }: Omit<SectionProps, "data">) {
  const upload = useServerFn(uploadClinicalDocument);
  const open = useServerFn(getDocumentUrl);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const file = f.get("file");
    if (!(file instanceof File) || !file.size) return setError("Escolha um arquivo.");
    const problem = fileProblem(file);
    if (problem) return setError(problem);
    f.set("tenant_id", tenant);
    f.set("client_id", client);
    setBusy(true);
    setError("");
    try {
      await upload({ data: f });
      form.reset();
      await qc.invalidateQueries({ queryKey: ["clinical-record", tenant, client] });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {writable.length > 0 && (
        <form onSubmit={submit} className="rounded-lg border p-4 mb-5 grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
          <label className="form-label">Arquivo (JPEG, PNG ou PDF, até 15 MB)<Input name="file" type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" required /></label>
          <label className="form-label">Tipo
            <select name="category" className="form-select"><option value="document">Documento</option><option value="exam">Exame</option></select>
          </label>
          <label className="form-label">Unidade
            <select name="branch_id" className="form-select">{writable.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
          </label>
          <Button type="submit" disabled={busy}><Upload /> {busy ? "Enviando…" : "Enviar"}</Button>
          {error && <p role="alert" className="text-sm text-destructive sm:col-span-4">{error}</p>}
        </form>
      )}
      {record.documents.length ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Arquivo</th><th>Tipo</th><th>Unidade</th><th>Enviado em</th><th /></tr></thead>
            <tbody>
              {record.documents.map((d) => (
                <tr key={d.id}>
                  <td className="font-medium break-all">{d.name} <span className="text-xs text-muted-foreground">({(d.size_bytes / 1024 / 1024).toFixed(1)} MB)</span></td>
                  <td>{d.category === "exam" ? "Exame" : "Documento"}</td>
                  <td>{branchName(d.branch_id)}</td>
                  <td>{date(d.created_at)}</td>
                  <td className="text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        const tab = window.open("", "_blank");
                        try {
                          const { url } = await open({ data: { tenant_id: tenant, id: d.id } });
                          if (tab) tab.location.href = url;
                          else window.location.href = url;
                        } catch (err) {
                          tab?.close();
                          setError(errorText(err));
                        }
                      }}
                    >
                      Abrir
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty icon={FileText} title="Nenhum arquivo" text="Envie documentos e exames do paciente; eles ficam em área privada." />
      )}
    </>
  );
}

function Templates({ tenant, data }: { tenant: string; data: ClinicalData }) {
  const [editing, setEditing] = useState<string | null | undefined>();
  const canWrite = data.branches.some((b) => b.write);
  return (
    <>
      {canWrite && <Button className="mb-4" onClick={() => setEditing(null)}><Plus /> Novo modelo</Button>}
      {data.templates.length ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Modelo</th><th>Especialidade</th><th>Perguntas</th><th>Situação</th><th /></tr></thead>
            <tbody>
              {data.templates.map((t) => (
                <tr key={t.id}>
                  <td><div className="font-medium">{t.name}</div>{t.description && <div className="text-xs text-muted-foreground line-clamp-1">{t.description}</div>}</td>
                  <td>{t.specialty || "—"}</td>
                  <td>{t.questions.length}</td>
                  <td><span className={`status ${t.active ? "active" : "inactive"}`}><span className="status-dot" />{t.active ? "Ativo" : "Inativo"}</span></td>
                  <td className="text-right">{canWrite && <Button size="icon" variant="ghost" aria-label={`Editar ${t.name}`} onClick={() => setEditing(t.id)}><Pencil /></Button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty icon={FileText} title="Nenhum modelo" text="Crie modelos de anamnese por especialidade." />
      )}
      {editing !== undefined && <TemplateEditor tenant={tenant} row={data.templates.find((t) => t.id === editing)} close={() => setEditing(undefined)} />}
    </>
  );
}

function TemplateEditor({ tenant, row, close }: { tenant: string; row: ClinicalData["templates"][number] | undefined; close: () => void }) {
  const save = useServerFn(saveTemplate);
  const qc = useQueryClient();
  const [questions, setQuestions] = useState<Question[]>(row?.questions ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const update = (i: number, patch: Partial<Question>) => setQuestions((qs) => qs.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const move = (i: number, d: number) => setQuestions((qs) => { const n = [...qs]; const [q] = n.splice(i, 1); if (q) n.splice(i + d, 0, q); return n; });
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "");
    setBusy(true);
    setError("");
    try {
      const parsed = templateSchema.safeParse({ ...(row ? { id: row.id } : {}), tenant_id: tenant, name: text("name"), description: text("description"), specialty: text("specialty"), active: f.get("active") === "on", questions: questions.map((q) => ({ ...q, options: choiceTypes.includes(q.type) ? q.options : [] })) });
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Confira os campos.");
      await save({ data: parsed.data });
      await qc.invalidateQueries({ queryKey: ["clinical", tenant] });
      close();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !busy) close(); }}>
      <DialogContent className="max-w-3xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{row ? "Editar modelo de anamnese" : "Novo modelo de anamnese"}</DialogTitle>
          <DialogDescription>Alterações valem para as próximas aplicações; anamneses já preenchidas mantêm as perguntas originais.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="form-label">Nome<Input name="name" required minLength={2} defaultValue={row?.name} /></label>
            <label className="form-label">Especialidade<Input name="specialty" defaultValue={row?.specialty} /></label>
          </div>
          <label className="form-label">Descrição<textarea name="description" className={textarea} defaultValue={row?.description} /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={row?.active ?? true} /> Modelo ativo</label>
          <div className="grid gap-3">
            <h3 className="font-semibold">Perguntas</h3>
            {questions.map((q, i) => (
              <div key={q.id} className="rounded-md border p-3 grid gap-3">
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
                  <Input aria-label={`Pergunta ${i + 1}`} placeholder={`Pergunta ${i + 1}`} value={q.label} onChange={(e) => update(i, { label: e.target.value })} />
                  <select aria-label={`Tipo da pergunta ${i + 1}`} className="form-select" value={q.type} onChange={(e) => update(i, { type: e.target.value as QuestionType })}>
                    {Object.entries(questionTypes).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                {choiceTypes.includes(q.type) && (
                  <Input aria-label={`Opções da pergunta ${i + 1}`} placeholder="Opções separadas por vírgula" defaultValue={q.options.join(", ")} onChange={(e) => update(i, { options: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} />
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2 text-sm mr-auto"><input type="checkbox" checked={q.required} onChange={(e) => update(i, { required: e.target.checked })} /> Obrigatória</label>
                  <Button type="button" size="icon" variant="ghost" aria-label="Subir" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                  <Button type="button" size="icon" variant="ghost" aria-label="Descer" disabled={i === questions.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
                  <Button type="button" size="icon" variant="ghost" aria-label="Remover pergunta" onClick={() => setQuestions((qs) => qs.filter((_, j) => j !== i))}><Trash2 /></Button>
                </div>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={() => setQuestions((qs) => [...qs, { id: crypto.randomUUID().slice(0, 8), label: "", type: "short_text", required: false, options: [] }])}><Plus /> Adicionar pergunta</Button>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancelar</Button>
            <Button type="submit" disabled={busy}>Salvar</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
