import { useState, type FormEvent } from "react";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Building2, Download, Package, Pencil, Plus, Search } from "lucide-react";
import { WorkspaceShell, workspaceOptions } from "./workspace";
import { Empty } from "./platform";
import { getProducts, saveProduct } from "@/lib/products.functions";
import { productSchema } from "@/lib/products.schemas";
import { money } from "@/lib/central.schemas";
import { toCsv, downloadCsv } from "@/lib/csv";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const productsOptions = (tenant_id: string) =>
  queryOptions({
    queryKey: ["products", tenant_id],
    queryFn: () => getProducts({ data: { tenant_id } }),
  });
type ProductsData = Awaited<ReturnType<typeof getProducts>>;

export function ProductsPage() {
  const { data: w } = useSuspenseQuery(workspaceOptions);
  const memberships = w.memberships.filter((m) => m.active && m.tenants?.status === "active");
  const [selected, setSelected] = useState("");
  const tenant =
    memberships.find((m) => m.tenant_id === selected)?.tenant_id ?? memberships[0]?.tenant_id;
  return (
    <WorkspaceShell workspace={w} section="Produtos">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Operação da empresa</div>
          <h1>Produtos</h1>
        </div>
        {memberships.length > 1 && (
          <select
            aria-label="Empresa"
            className="form-select max-w-xs"
            value={tenant}
            onChange={(e) => setSelected(e.target.value)}
          >
            {memberships.map((m) => (
              <option key={m.tenant_id} value={m.tenant_id}>
                {m.tenants?.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {tenant ? (
        <ProductsList key={tenant} tenant={tenant} />
      ) : (
        <Empty
          icon={Building2}
          title="Nenhuma empresa vinculada"
          text="Os produtos pertencem ao ambiente de cada empresa."
        />
      )}
    </WorkspaceShell>
  );
}
function ProductsList({ tenant }: { tenant: string }) {
  const { data } = useSuspenseQuery(productsOptions(tenant));
  const [search, setSearch] = useState("");
  const [unit, setUnit] = useState("");
  const [status, setStatus] = useState("all");
  const [editing, setEditing] = useState<string | null | undefined>();
  const [notice, setNotice] = useState("");
  if (!data.allowed)
    return (
      <Empty
        icon={Package}
        title="Produtos indisponíveis"
        text="Este módulo não está contratado ou seu acesso não foi autorizado. Consulte o responsável pela empresa."
      />
    );
  const branchName = (id: string) =>
    data.branches.find((b) => b.id === id)?.name ?? "Unidade restrita";
  const canWrite = (id: string) => data.branches.some((b) => b.id === id && b.write);
  const filtered = data.products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) &&
      (!unit || p.branch_id === unit) &&
      (status === "all" || p.active === (status === "active")),
  );
  return (
    <>
      {notice && (
        <div role="status" className="notice mb-4">
          {notice}
        </div>
      )}
      <div className="flex justify-between items-center gap-3 mb-5">
        <span className="text-sm text-muted-foreground">
          {data.products.length} {data.products.length === 1 ? "registro" : "registros"}
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={!filtered.length}
            onClick={() =>
              downloadCsv(
                "produtos",
                toCsv(
                  ["Nome", "Unidade", "Valor", "Comissão (%)", "Situação", "Descrição"],
                  filtered.map((p) => [
                    p.name,
                    branchName(p.branch_id),
                    money(p.price),
                    p.commission_percent,
                    p.active ? "Ativo" : "Inativo",
                    p.description,
                  ]),
                ),
              )
            }
          >
            <Download />
            Exportar CSV
          </Button>
          {data.branches.some((b) => b.write && b.active) && (
            <Button onClick={() => setEditing(null)}>
              <Plus />
              Novo produto
            </Button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <div className="relative flex-1 min-w-40">
          <Search className="absolute left-3 top-3 text-muted-foreground" size={16} />
          <Input
            className="pl-9"
            placeholder="Buscar por nome"
            aria-label="Buscar por nome"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="form-select w-full sm:w-auto"
          aria-label="Filtrar por unidade"
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
        >
          <option value="">Todas as unidades</option>
          {data.branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          className="form-select w-full sm:w-auto"
          aria-label="Filtrar por situação"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="all">Todas as situações</option>
          <option value="active">Ativos</option>
          <option value="inactive">Inativos</option>
        </select>
      </div>
      {filtered.length ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Produto</th>
                <th>Unidade</th>
                <th>Valor</th>
                <th>Comissão</th>
                <th>Situação</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="font-medium">{p.name}</div>
                    {p.description && (
                      <div className="text-xs text-muted-foreground line-clamp-1">
                        {p.description}
                      </div>
                    )}
                  </td>
                  <td>{branchName(p.branch_id)}</td>
                  <td>{money(p.price)}</td>
                  <td>{Number(p.commission_percent).toLocaleString("pt-BR")}%</td>
                  <td>
                    <span className={`status ${p.active ? "active" : "inactive"}`}>
                      <span className="status-dot" />
                      {p.active ? "Ativo" : "Inativo"}
                    </span>
                  </td>
                  <td className="text-right">
                    {canWrite(p.branch_id) && (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Editar ${p.name}`}
                        onClick={() => setEditing(p.id)}
                      >
                        <Pencil />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          icon={Package}
          title="Nenhum produto encontrado"
          text="Cadastre produtos para registrá-los nas visitas."
        />
      )}
      {editing !== undefined && (
        <ProductEditor
          tenant={tenant}
          data={data}
          id={editing}
          close={() => setEditing(undefined)}
          done={() => {
            setEditing(undefined);
            setNotice("Produto salvo com sucesso.");
          }}
        />
      )}
    </>
  );
}
function ProductEditor({
  tenant,
  data,
  id,
  close,
  done,
}: {
  tenant: string;
  data: ProductsData;
  id: string | null;
  close: () => void;
  done: () => void;
}) {
  const row = data.products.find((p) => p.id === id);
  const available = data.branches.filter((b) => b.write && b.active);
  const save = useServerFn(saveProduct);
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
      await save({
        data: productSchema.parse({
          ...(id ? { id } : {}),
          tenant_id: tenant,
          branch_id: text("branch_id"),
          name: text("name"),
          description: text("description"),
          price: text("price"),
          commission_percent: text("commission_percent"),
          active: f.get("active") === "on",
        }),
      });
      await qc.invalidateQueries({ queryKey: ["products", tenant] });
      done();
    } catch (err) {
      setError(
        err instanceof Error && !err.message.startsWith("[")
          ? err.message
          : "Confira os campos obrigatórios.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o && !busy) close();
      }}
    >
      <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{id ? "Editar produto" : "Novo produto"}</DialogTitle>
          <DialogDescription>{row?.name ?? "Dados do produto"}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <label className="form-label">
            Nome
            <Input name="name" required minLength={2} defaultValue={row?.name} />
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="form-label">
              Unidade
              <select
                name="branch_id"
                required
                className="form-select"
                defaultValue={row?.branch_id ?? available[0]?.id ?? ""}
              >
                {available.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-label">
              Valor de venda (R$)
              <Input
                name="price"
                type="number"
                min={0}
                step="0.01"
                required
                defaultValue={row?.price ?? 0}
              />
            </label>
            <label className="form-label">
              Comissão (%)
              <Input
                name="commission_percent"
                type="number"
                min={0}
                max={100}
                step="0.01"
                required
                defaultValue={row?.commission_percent ?? 0}
              />
            </label>
          </div>
          <label className="form-label">
            Descrição
            <textarea
              name="description"
              className="min-h-20 rounded-md border border-input bg-background p-3 text-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              defaultValue={row?.description}
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked={row?.active ?? true} />
            Produto ativo
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={close}>
              Cancelar
            </Button>
            <Button type="submit" disabled={busy}>
              Salvar
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
