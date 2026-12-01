import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { queryOptions, useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getClients, saveClient } from "@/lib/central.functions";
import { WorkspaceShell, workspaceOptions } from "@/components/central/workspace";
import { pageHead } from "@/lib/central.schemas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Empty } from "@/components/central/platform";
import { Plus, Search, Users, Pencil, Download } from "lucide-react";
import { toCsv, downloadCsv } from "@/lib/csv";
const clientsOptions = (tenant_id: string) =>
  queryOptions({
    queryKey: ["clients", tenant_id],
    queryFn: () => getClients({ data: { tenant_id } }),
  });
export const Route = createFileRoute("/_authenticated/clientes")({
  head: () => pageHead("Clientes", "Cadastro de clientes da sua empresa."),
  loader: async ({ context }) => {
    const w = await context.queryClient.ensureQueryData(workspaceOptions);
    const t = w.memberships[0]?.tenant_id;
    if (t) await context.queryClient.ensureQueryData(clientsOptions(t));
  },
  component: Clients,
});
function Clients() {
  const { data: w } = useSuspenseQuery(workspaceOptions);
  const t = w.memberships[0]?.tenant_id;
  if (!t)
    return (
      <WorkspaceShell workspace={w}>
        <Empty
          icon={Users}
          title="Nenhuma empresa vinculada"
          text="O cadastro de clientes está disponível dentro do ambiente de cada empresa."
        />
      </WorkspaceShell>
    );
  return <ClientList tenant={t} />;
}
function ClientList({ tenant }: { tenant: string }) {
  const { data: w } = useSuspenseQuery(workspaceOptions);
  const { data: clients } = useSuspenseQuery(clientsOptions(tenant));
  const save = useServerFn(saveClient);
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<(typeof clients)[number] | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await save({
        data: {
          ...(editing ? { id: editing.id } : {}),
          tenant_id: tenant,
          name: String(f.get("name")),
          phone: String(f.get("phone")),
          email: String(f.get("email")),
          notes: String(f.get("notes")),
        },
      });
      setEditing(undefined);
      setNotice("Cliente salvo com sucesso.");
      await qc.invalidateQueries({ queryKey: ["clients", tenant] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }
  const filtered = clients.filter((c) =>
    `${c.name} ${c.phone}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <WorkspaceShell workspace={w} section="Clientes">
      <div className="page-heading">
        <div>
          <h1>Clientes</h1>
          <p>O relacionamento com seus clientes começa aqui.</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={!filtered.length}
            onClick={() =>
              downloadCsv(
                "clientes",
                toCsv(
                  ["Nome", "Telefone", "E-mail", "Observações"],
                  filtered.map((c) => [c.name, c.phone, c.email, c.notes]),
                ),
              )
            }
          >
            <Download />
            Exportar CSV
          </Button>
          <Button onClick={() => setEditing(null)}>
            <Plus />
            Novo cliente
          </Button>
        </div>
      </div>
      {notice && (
        <p role="status" className="bg-success-soft text-success p-3 mb-5 rounded-md">
          {notice}
        </p>
      )}
      <div className="relative max-w-sm mb-5">
        <Search className="absolute top-3 left-3 size-4 text-muted-foreground" />
        <Input
          className="pl-9 bg-card h-10"
          placeholder="Buscar nome ou telefone…"
          aria-label="Buscar clientes"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="table-wrap">
        {filtered.length ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Telefone</th>
                <th>E-mail</th>
                <th>Cadastro</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td className="font-semibold">{c.name}</td>
                  <td>{c.phone}</td>
                  <td>{c.email || "—"}</td>
                  <td>{new Date(c.created_at).toLocaleDateString("pt-BR")}</td>
                  <td>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Editar ${c.name}`}
                      onClick={() => setEditing(c)}
                    >
                      <Pencil />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty
            icon={Users}
            title="Nenhum cliente encontrado"
            text="Cadastre seu primeiro cliente ou ajuste a busca."
          />
        )}
      </div>
      <p className="text-xs text-muted-foreground mt-4">
        {filtered.length} clientes · até 100 registros nesta listagem inicial
      </p>
      {editing !== undefined && (
        <Dialog open onOpenChange={() => setEditing(undefined)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editing ? "Editar cliente" : "Novo cliente"}</DialogTitle>
              <DialogDescription>Dados do cliente exclusivos desta empresa.</DialogDescription>
            </DialogHeader>
            <form onSubmit={submit} className="space-y-4 mt-3">
              <label className="form-label">
                Nome completo
                <Input name="name" defaultValue={editing?.name} minLength={2} required />
              </label>
              <label className="form-label">
                Telefone / WhatsApp
                <Input name="phone" defaultValue={editing?.phone} minLength={8} required />
              </label>
              <label className="form-label">
                E-mail
                <Input type="email" name="email" defaultValue={editing?.email} />
              </label>
              <label className="form-label">
                Observações
                <Input name="notes" defaultValue={editing?.notes} />
              </label>
              {error && (
                <p role="alert" className="text-destructive text-xs">
                  {error}
                </p>
              )}
              <div className="flex justify-end gap-3 pt-3">
                <Button type="button" variant="outline" onClick={() => setEditing(undefined)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? "Salvando…" : "Salvar cliente"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </WorkspaceShell>
  );
}
