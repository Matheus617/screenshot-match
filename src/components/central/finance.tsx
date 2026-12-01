import { useState, type FormEvent } from "react";
import { queryOptions, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Building2, CheckCircle2, Download, History, Pencil, Plus, Search, Trash2, Wallet } from "lucide-react";
import { WorkspaceShell, workspaceOptions } from "./workspace";
import { Empty } from "./platform";
import { deleteEntry, getEntryHistory, getFinance, saveAccount, saveEntry, settleEntry } from "@/lib/finance.functions";
import {
  accountKinds,
  accountSchema,
  entrySchema,
  financePeriods,
  paymentMethods,
  periodLabels,
  periodRange,
  summarizeFinance,
  type FinancePeriod,
} from "@/lib/finance.schemas";
import { money } from "@/lib/central.schemas";
import { toCsv, downloadCsv } from "@/lib/csv";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const financeOptions = (tenant_id: string) =>
  queryOptions({ queryKey: ["finance", tenant_id], queryFn: () => getFinance({ data: { tenant_id } }) });
type FinanceData = Awaited<ReturnType<typeof getFinance>>;
type Entry = FinanceData["entries"][number];
const today = () => new Date().toLocaleDateString("en-CA");
const date = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");
const errorText = (err: unknown) =>
  err instanceof Error && !err.message.startsWith("[") ? err.message : "Confira os campos obrigatórios.";

export function FinancePage() {
  const { data: w } = useSuspenseQuery(workspaceOptions);
  const memberships = w.memberships.filter((m) => m.active && m.tenants?.status === "active");
  const [selected, setSelected] = useState("");
  const tenant = memberships.find((m) => m.tenant_id === selected)?.tenant_id ?? memberships[0]?.tenant_id;
  return (
    <WorkspaceShell workspace={w} section="Financeiro">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Gestão da empresa</div>
          <h1>Financeiro</h1>
        </div>
        {memberships.length > 1 && (
          <select aria-label="Empresa" className="form-select max-w-xs" value={tenant} onChange={(e) => setSelected(e.target.value)}>
            {memberships.map((m) => (
              <option key={m.tenant_id} value={m.tenant_id}>{m.tenants?.name}</option>
            ))}
          </select>
        )}
      </div>
      {tenant ? (
        <FinanceBoard key={tenant} tenant={tenant} />
      ) : (
        <Empty icon={Building2} title="Nenhuma empresa vinculada" text="O financeiro pertence ao ambiente de cada empresa." />
      )}
    </WorkspaceShell>
  );
}

function FinanceBoard({ tenant }: { tenant: string }) {
  const { data } = useSuspenseQuery(financeOptions(tenant));
  const [tab, setTab] = useState<"entries" | "accounts">("entries");
  const [notice, setNotice] = useState("");
  if (!data.allowed)
    return (
      <Empty icon={Wallet} title="Financeiro indisponível" text="Este módulo não está contratado ou seu acesso não foi autorizado. Consulte o responsável pela empresa." />
    );
  return (
    <>
      {notice && <div role="status" className="notice mb-4">{notice}</div>}
      <div role="tablist" className="flex gap-2 mb-5">
        {(["entries", "accounts"] as const).map((t) => (
          <Button key={t} role="tab" aria-selected={tab === t} variant={tab === t ? "default" : "outline"} onClick={() => setTab(t)}>
            {t === "entries" ? "Lançamentos" : "Contas, clientes e fornecedores"}
          </Button>
        ))}
      </div>
      {tab === "entries" ? <Entries tenant={tenant} data={data} notify={setNotice} /> : <Accounts tenant={tenant} data={data} notify={setNotice} />}
    </>
  );
}

function Metric({ title, value, tone }: { title: string; value: number; tone?: string }) {
  return (
    <article className="metric">
      <h2 className="text-xs text-muted-foreground font-medium">{title}</h2>
      <div className={`metric-number ${tone ?? ""}`}>{money(value)}</div>
    </article>
  );
}

function Entries({ tenant, data, notify }: { tenant: string; data: FinanceData; notify: (s: string) => void }) {
  const [period, setPeriod] = useState<FinancePeriod>("month");
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [unit, setUnit] = useState("");
  const [editing, setEditing] = useState<string | null | undefined>();
  const [settling, setSettling] = useState<Entry | null>(null);
  const [history, setHistory] = useState<Entry | null>(null);
  const [error, setError] = useState("");
  const remove = useServerFn(deleteEntry);
  const qc = useQueryClient();
  const range = periodRange(period);
  const scoped = data.entries.filter((e) => !unit || e.branch_id === unit);
  const summary = summarizeFinance(scoped, range);
  const account = (id: string | null) => data.accounts.find((a) => a.id === id)?.name ?? "";
  const branchName = (id: string) => data.branches.find((b) => b.id === id)?.name ?? "Unidade restrita";
  const canWrite = (id: string) => data.branches.some((b) => b.id === id && b.write);
  const q = search.toLowerCase();
  const filtered = scoped.filter((e) => {
    const ref = e.status === "closed" ? e.paid_at : e.due_date;
    return (
      (!range || (!!ref && ref >= range.from && ref <= range.to)) &&
      (!kind || e.kind === kind) &&
      (!status || e.status === status) &&
      [e.description, e.category, account(e.account_id)].some((v) => v.toLowerCase().includes(q))
    );
  });
  async function del(e: Entry) {
    if (!confirm(`Excluir o lançamento "${e.description}"? A exclusão fica registrada no histórico.`)) return;
    setError("");
    try {
      await remove({ data: { tenant_id: tenant, id: e.id } });
      await qc.invalidateQueries({ queryKey: ["finance", tenant] });
      notify("Lançamento excluído.");
    } catch (err) {
      setError(errorText(err));
    }
  }
  return (
    <>
      <div className="flex flex-wrap gap-3 mb-5">
        <select aria-label="Período" className="form-select w-full sm:w-auto" value={period} onChange={(e) => setPeriod(e.target.value as FinancePeriod)}>
          {financePeriods.map((p) => <option key={p} value={p}>{periodLabels[p]}</option>)}
        </select>
        <select aria-label="Filtrar por unidade" className="form-select w-full sm:w-auto" value={unit} onChange={(e) => setUnit(e.target.value)}>
          <option value="">Todas as unidades</option>
          {data.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-5 mb-6">
        <Metric title="A receber em aberto" value={summary.receivable} />
        <Metric title="Recebido" value={summary.received} tone="text-success" />
        <Metric title="A pagar em aberto" value={summary.payable} />
        <Metric title="Pago" value={summary.paid} tone="text-destructive" />
        <Metric title="Saldo do período" value={summary.balance} tone={summary.balance < 0 ? "text-destructive" : "text-success"} />
      </div>
      {error && <p role="alert" className="text-sm text-destructive mb-4">{error}</p>}
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <div className="relative flex-1 min-w-40">
          <Search className="absolute left-3 top-3 text-muted-foreground" size={16} />
          <Input className="pl-9" placeholder="Buscar descrição, categoria ou conta" aria-label="Buscar lançamentos" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select aria-label="Filtrar por tipo" className="form-select w-full sm:w-auto" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Entradas e saídas</option>
          <option value="in">Entradas</option>
          <option value="out">Saídas</option>
        </select>
        <select aria-label="Filtrar por situação" className="form-select w-full sm:w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Abertos e fechados</option>
          <option value="open">Abertos</option>
          <option value="closed">Fechados</option>
        </select>
        <Button
          variant="outline"
          disabled={!filtered.length}
          onClick={() =>
            downloadCsv("financeiro", toCsv(
              ["Vencimento", "Tipo", "Descrição", "Conta", "Categoria", "Valor", "Situação", "Pagamento", "Forma", "Unidade"],
              filtered.map((e) => [date(e.due_date), e.kind === "in" ? "Entrada" : "Saída", e.description, account(e.account_id), e.category, money(e.amount), e.status === "open" ? "Aberto" : "Fechado", date(e.paid_at), e.payment_method, branchName(e.branch_id)]),
            ))
          }
        >
          <Download /> Exportar CSV
        </Button>
        {data.branches.some((b) => b.write && b.active) && (
          <Button onClick={() => setEditing(null)}><Plus /> Novo lançamento</Button>
        )}
      </div>
      {filtered.length ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Vencimento</th><th>Descrição</th><th>Valor</th><th>Situação</th><th>Unidade</th><th /></tr>
            </thead>
            <tbody>
              {filtered.map((e) => (
                <tr key={e.id}>
                  <td>{date(e.due_date)}</td>
                  <td>
                    <div className="font-medium">{e.description}</div>
                    <div className="text-xs text-muted-foreground">{[account(e.account_id), e.category].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td className={e.kind === "in" ? "text-success font-medium" : "text-destructive font-medium"}>
                    {e.kind === "in" ? "+" : "−"} {money(e.amount)}
                  </td>
                  <td>
                    <span className={`status ${e.status === "closed" ? "active" : "inactive"}`}>
                      <span className="status-dot" />
                      {e.status === "closed" ? `Pago em ${date(e.paid_at)}` : "Aberto"}
                    </span>
                  </td>
                  <td>{branchName(e.branch_id)}</td>
                  <td className="text-right whitespace-nowrap">
                    <Button size="icon" variant="ghost" aria-label={`Histórico de ${e.description}`} onClick={() => setHistory(e)}><History /></Button>
                    {canWrite(e.branch_id) && (
                      <>
                        {e.status === "open" && (
                          <Button size="icon" variant="ghost" aria-label={`Baixar ${e.description}`} onClick={() => setSettling(e)}><CheckCircle2 /></Button>
                        )}
                        <Button size="icon" variant="ghost" aria-label={`Editar ${e.description}`} onClick={() => setEditing(e.id)}><Pencil /></Button>
                        <Button size="icon" variant="ghost" aria-label={`Excluir ${e.description}`} onClick={() => del(e)}><Trash2 /></Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty icon={Wallet} title="Nenhum lançamento no período" text="Registre entradas e saídas para acompanhar o caixa." />
      )}
      {editing !== undefined && (
        <EntryEditor tenant={tenant} data={data} row={data.entries.find((e) => e.id === editing)} close={() => setEditing(undefined)} done={() => { setEditing(undefined); notify("Lançamento salvo com sucesso."); }} />
      )}
      {settling && <SettleDialog tenant={tenant} entry={settling} close={() => setSettling(null)} done={() => { setSettling(null); notify("Lançamento baixado."); }} />}
      {history && <HistoryDialog tenant={tenant} entry={history} close={() => setHistory(null)} />}
    </>
  );
}

function FormDialog({ title, description, busy, close, children }: { title: string; description: string; busy: boolean; close: () => void; children: React.ReactNode }) {
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !busy) close(); }}>
      <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
function Actions({ busy, close, error }: { busy: boolean; close: () => void; error: string }) {
  return (
    <>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancelar</Button>
        <Button type="submit" disabled={busy}>Salvar</Button>
      </div>
    </>
  );
}
function MethodSelect({ value }: { value?: string }) {
  return (
    <select name="payment_method" className="form-select" defaultValue={value ?? ""}>
      <option value="">Não informada</option>
      {paymentMethods.map((m) => <option key={m} value={m}>{m}</option>)}
      {value && !paymentMethods.includes(value) && <option value={value}>{value}</option>}
    </select>
  );
}

function EntryEditor({ tenant, data, row, close, done }: { tenant: string; data: FinanceData; row?: Entry; close: () => void; done: () => void }) {
  const available = data.branches.filter((b) => b.write && (b.active || b.id === row?.branch_id));
  const save = useServerFn(saveEntry);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [closed, setClosed] = useState(row?.status === "closed");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "");
    setBusy(true);
    setError("");
    try {
      await save({
        data: entrySchema.parse({
          ...(row ? { id: row.id } : {}),
          tenant_id: tenant,
          branch_id: text("branch_id"),
          account_id: text("account_id") || null,
          kind: text("kind"),
          description: text("description"),
          category: text("category"),
          amount: text("amount"),
          due_date: text("due_date"),
          status: closed ? "closed" : "open",
          paid_at: closed ? text("paid_at") || null : null,
          payment_method: closed ? text("payment_method") : "",
        }),
      });
      await qc.invalidateQueries({ queryKey: ["finance", tenant] });
      done();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <FormDialog title={row ? "Editar lançamento" : "Novo lançamento"} description={row?.description ?? "Entrada ou saída"} busy={busy} close={close}>
      <form onSubmit={submit} className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="form-label">Tipo
            <select name="kind" className="form-select" defaultValue={row?.kind ?? "in"}>
              <option value="in">Entrada</option>
              <option value="out">Saída</option>
            </select>
          </label>
          <label className="form-label">Unidade
            <select name="branch_id" required className="form-select" defaultValue={row?.branch_id ?? available[0]?.id ?? ""}>
              {available.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
        </div>
        <label className="form-label">Descrição<Input name="description" required minLength={2} defaultValue={row?.description} /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="form-label">Conta / cliente
            <select name="account_id" className="form-select" defaultValue={row?.account_id ?? ""}>
              <option value="">Sem conta</option>
              {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label className="form-label">Categoria<Input name="category" defaultValue={row?.category} /></label>
          <label className="form-label">Valor (R$)<Input name="amount" type="number" min={0.01} step="0.01" required defaultValue={row?.amount} /></label>
          <label className="form-label">Vencimento<Input name="due_date" type="date" required defaultValue={row?.due_date ?? today()} /></label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} /> Lançamento fechado (pago ou recebido)
        </label>
        {closed && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="form-label">Data de pagamento<Input name="paid_at" type="date" required defaultValue={row?.paid_at ?? today()} /></label>
            <label className="form-label">Forma de pagamento<MethodSelect value={row?.payment_method} /></label>
          </div>
        )}
        <Actions busy={busy} close={close} error={error} />
      </form>
    </FormDialog>
  );
}

function SettleDialog({ tenant, entry, close, done }: { tenant: string; entry: Entry; close: () => void; done: () => void }) {
  const settle = useServerFn(settleEntry);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await settle({ data: { tenant_id: tenant, id: entry.id, paid_at: String(f.get("paid_at")), payment_method: String(f.get("payment_method") ?? "") } });
      await qc.invalidateQueries({ queryKey: ["finance", tenant] });
      done();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <FormDialog title="Baixar lançamento" description={`${entry.description} · ${money(entry.amount)}`} busy={busy} close={close}>
      <form onSubmit={submit} className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="form-label">Data de pagamento<Input name="paid_at" type="date" required defaultValue={today()} /></label>
          <label className="form-label">Forma de pagamento<MethodSelect /></label>
        </div>
        <Actions busy={busy} close={close} error={error} />
      </form>
    </FormDialog>
  );
}

const actionLabels: Record<string, string> = { INSERT: "Criado", UPDATE: "Alterado", DELETE: "Excluído" };
const fieldLabels: Record<string, string> = { description: "Descrição", amount: "Valor", due_date: "Vencimento", status: "Situação", paid_at: "Pagamento", payment_method: "Forma", category: "Categoria", kind: "Tipo", branch_id: "Unidade", account_id: "Conta" };
function HistoryDialog({ tenant, entry, close }: { tenant: string; entry: Entry; close: () => void }) {
  const fetchHistory = useServerFn(getEntryHistory);
  const { data, isPending, error } = useQuery({ queryKey: ["finance-history", tenant, entry.id], queryFn: () => fetchHistory({ data: { tenant_id: tenant, id: entry.id } }) });
  return (
    <FormDialog title="Histórico do lançamento" description={entry.description} busy={false} close={close}>
      {isPending ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">Não foi possível consultar o histórico.</p>
      ) : (
        <ol className="grid gap-3">
          {(data ?? []).map((h, i) => {
            const changed = h.action === "UPDATE"
              ? Object.keys(fieldLabels).filter((k) => JSON.stringify(h.changes.before?.[k]) !== JSON.stringify(h.changes.after?.[k])).map((k) => fieldLabels[k])
              : [];
            return (
              <li key={i} className="rounded-md border p-3 text-sm">
                <div className="font-medium">{actionLabels[h.action] ?? h.action} · {new Date(h.created_at).toLocaleString("pt-BR")}</div>
                <div className="text-muted-foreground">{h.actor_name || "Usuário"}{changed.length ? ` · ${changed.join(", ")}` : ""}</div>
              </li>
            );
          })}
          {!data?.length && <li className="text-sm text-muted-foreground">Sem registros.</li>}
        </ol>
      )}
    </FormDialog>
  );
}

function Accounts({ tenant, data, notify }: { tenant: string; data: FinanceData; notify: (s: string) => void }) {
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<string | null | undefined>();
  const list = data.accounts.filter((a) => a.name.toLowerCase().includes(search.toLowerCase()));
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <div className="relative flex-1 min-w-40">
          <Search className="absolute left-3 top-3 text-muted-foreground" size={16} />
          <Input className="pl-9" placeholder="Buscar por nome" aria-label="Buscar contas por nome" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {data.canEditAccounts && <Button onClick={() => setEditing(null)}><Plus /> Nova conta</Button>}
      </div>
      {list.length ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Nome</th><th>Tipo</th><th>Contato</th><th>CPF</th><th /></tr></thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.id}>
                  <td><div className="font-medium">{a.name}</div>{a.notes && <div className="text-xs text-muted-foreground line-clamp-1">{a.notes}</div>}</td>
                  <td>{accountKinds[a.kind as keyof typeof accountKinds] ?? a.kind}</td>
                  <td>{a.contact || "—"}</td>
                  <td>{a.document || "—"}</td>
                  <td className="text-right">
                    {data.canEditAccounts && <Button size="icon" variant="ghost" aria-label={`Editar ${a.name}`} onClick={() => setEditing(a.id)}><Pencil /></Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty icon={Wallet} title="Nenhuma conta encontrada" text="Cadastre clientes, fornecedores e outras contas para vincular aos lançamentos." />
      )}
      {editing !== undefined && (
        <AccountEditor tenant={tenant} row={data.accounts.find((a) => a.id === editing)} close={() => setEditing(undefined)} done={() => { setEditing(undefined); notify("Conta salva com sucesso."); }} />
      )}
    </>
  );
}

function AccountEditor({ tenant, row, close, done }: { tenant: string; row?: FinanceData["accounts"][number]; close: () => void; done: () => void }) {
  const save = useServerFn(saveAccount);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "");
    setBusy(true);
    setError("");
    try {
      await save({ data: accountSchema.parse({ ...(row ? { id: row.id } : {}), tenant_id: tenant, name: text("name"), kind: text("kind"), contact: text("contact"), document: text("document"), notes: text("notes") }) });
      await qc.invalidateQueries({ queryKey: ["finance", tenant] });
      done();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <FormDialog title={row ? "Editar conta" : "Nova conta"} description={row?.name ?? "Cliente, fornecedor ou outro"} busy={busy} close={close}>
      <form onSubmit={submit} className="grid gap-4">
        <label className="form-label">Nome<Input name="name" required minLength={2} defaultValue={row?.name} /></label>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="form-label">Tipo
            <select name="kind" className="form-select" defaultValue={row?.kind ?? "client"}>
              {Object.entries(accountKinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="form-label">Contato<Input name="contact" defaultValue={row?.contact} /></label>
          <label className="form-label">CPF<Input name="document" maxLength={20} defaultValue={row?.document} /></label>
        </div>
        <label className="form-label">Observações
          <textarea name="notes" className="min-h-20 rounded-md border border-input bg-background p-3 text-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring" defaultValue={row?.notes} />
        </label>
        <Actions busy={busy} close={close} error={error} />
      </form>
    </FormDialog>
  );
}
