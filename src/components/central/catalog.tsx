import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Building2, Download, Plus, Search, Pencil, ChevronLeft, ChevronRight } from "lucide-react";
import { WorkspaceShell, workspaceOptions } from "./workspace";
import { Empty } from "./platform";
import { CatalogEditor } from "./catalog-editor";
import { catalogOptions, type CatalogData } from "@/lib/catalog-options";
import { catalogNames, weekdays, type CatalogKind } from "@/lib/catalog.schemas";
import { money } from "@/lib/central.schemas";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toCsv, downloadCsv } from "@/lib/csv";

export function CatalogPage({ kind }: { kind: CatalogKind }) {
  const { data: w } = useSuspenseQuery(workspaceOptions);
  const memberships = w.memberships.filter((m) => m.active && m.tenants?.status === "active");
  const [selected, setSelected] = useState("");
  const tenant =
    memberships.find((m) => m.tenant_id === selected)?.tenant_id ?? memberships[0]?.tenant_id;
  return (
    <WorkspaceShell workspace={w} section={catalogNames[kind]}>
      <div className="page-heading">
        <div>
          <div className="eyebrow">Operação da empresa</div>
          <h1>{catalogNames[kind]}</h1>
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
        <CatalogList key={`${tenant}-${kind}`} kind={kind} tenant={tenant} />
      ) : (
        <Empty
          icon={Building2}
          title="Nenhuma empresa vinculada"
          text="Este cadastro pertence ao ambiente de cada empresa."
        />
      )}
    </WorkspaceShell>
  );
}
function CatalogList({ kind, tenant }: { kind: CatalogKind; tenant: string }) {
  const { data } = useSuspenseQuery(catalogOptions(tenant, kind));
  return <CatalogPanel kind={kind} tenant={tenant} data={data} />;
}
export function CatalogPanel({
  kind,
  tenant,
  data,
}: {
  kind: CatalogKind;
  tenant: string;
  data: CatalogData;
}) {
  const [search, setSearch] = useState(""),
    [unit, setUnit] = useState(""),
    [status, setStatus] = useState("all"),
    [page, setPage] = useState(0);
  const [editing, setEditing] = useState<string | null | undefined>();
  const [notice, setNotice] = useState("");
  if (!data.allowed)
    return (
      <Empty
        icon={Building2}
        title="Cadastro indisponível"
        text="Este módulo não está contratado ou seu acesso não foi autorizado. Consulte o responsável pela empresa."
      />
    );
  const source =
    kind === "branches"
      ? data.branches
      : kind === "professionals"
        ? data.professionals
        : data.services;
  const filtered = source.filter((row) => {
    const primary = "branch_id" in row ? row.branch_id : row.id;
    return (
      row.name.toLowerCase().includes(search.toLowerCase()) &&
      (status === "all" || row.active === (status === "active")) &&
      (!unit ||
        primary === unit ||
        (kind === "professionals" &&
          data.schedules.some((s) => s.professional_id === row.id && s.branch_id === unit)))
    );
  });
  const last = Math.max(0, Math.ceil(filtered.length / 20) - 1),
    current = Math.min(page, last);
  const write = (branch_id: string) =>
    data.access.some((a) => a.branch_id === branch_id && a.write && a.read);
  const canCreate =
    kind === "branches"
      ? data.access.some((a) => a.branch_id === null && a.write && a.read)
      : data.branches.some((b) => b.active && write(b.id));
  const branchName = (id: string) =>
    data.branches.find((b) => b.id === id)?.name ?? "Unidade restrita";
  return (
    <>
      {notice && (
        <div role="status" className="notice mb-4">
          {notice}
        </div>
      )}
      <div className="flex justify-between items-center gap-3 mb-5">
        <span className="text-sm text-muted-foreground">
          {source.length} {source.length === 1 ? "registro" : "registros"}
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={!filtered.length}
            onClick={() => {
              const situ = (a: boolean) => (a ? "Ativo" : "Inativo");
              const csv =
                kind === "branches"
                  ? toCsv(
                      ["Nome", "Identificador", "Responsável", "Telefone", "Situação"],
                      data.branches
                        .filter((b) => filtered.some((f) => f.id === b.id))
                        .map((b) => [
                          b.name,
                          b.identifier,
                          b.responsible_name,
                          b.phone,
                          situ(b.active),
                        ]),
                    )
                  : kind === "professionals"
                    ? toCsv(
                        [
                          "Nome",
                          "Unidade principal",
                          "Telefone",
                          "E-mail",
                          "Especialidade",
                          "Sala padrão",
                          "Horários",
                          "Situação",
                        ],
                        data.professionals
                          .filter((p) => filtered.some((f) => f.id === p.id))
                          .map((p) => [
                            p.name,
                            branchName(p.branch_id),
                            p.phone,
                            p.email,
                            p.specialty,
                            p.default_room,
                            data.schedules
                              .filter((s) => s.professional_id === p.id)
                              .map(
                                (s) =>
                                  `${weekdays[s.weekday]} ${s.starts_at.slice(0, 5)}-${s.ends_at.slice(0, 5)} (${branchName(s.branch_id)})`,
                              )
                              .join(", "),
                            situ(p.active),
                          ]),
                      )
                    : toCsv(
                        ["Nome", "Unidade", "Duração (min)", "Valor", "Comissão (%)", "Situação"],
                        data.services
                          .filter((v) => filtered.some((f) => f.id === v.id))
                          .map((v) => [
                            v.name,
                            branchName(v.branch_id),
                            v.duration_minutes,
                            money(v.price),
                            v.commission_percent,
                            situ(v.active),
                          ]),
                      );
              downloadCsv(
                kind === "branches"
                  ? "unidades"
                  : kind === "professionals"
                    ? "profissionais"
                    : "servicos",
                csv,
              );
            }}
          >
            <Download />
            Exportar CSV
          </Button>
          {canCreate && (
            <Button onClick={() => setEditing(null)}>
              <Plus />
              {kind === "branches"
                ? "Nova unidade"
                : kind === "professionals"
                  ? "Novo profissional"
                  : "Novo serviço"}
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
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
        </div>
        {kind !== "branches" && (
          <select
            className="form-select w-full sm:w-auto"
            aria-label="Filtrar por unidade"
            value={unit}
            onChange={(e) => {
              setUnit(e.target.value);
              setPage(0);
            }}
          >
            <option value="">Todas as unidades</option>
            {data.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
        <select
          className="form-select w-full sm:w-auto"
          aria-label="Filtrar por situação"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(0);
          }}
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
                <th>Nome</th>
                <th>{kind === "branches" ? "Responsável / telefone" : "Unidade"}</th>
                <th>
                  {kind === "services"
                    ? "Duração / valor"
                    : kind === "professionals"
                      ? "Especialidade / horários"
                      : "Funcionamento"}
                </th>
                <th>Situação</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.slice(current * 20, current * 20 + 20).map((row) => {
                const primary = "branch_id" in row ? row.branch_id : row.id;
                const person = data.professionals.find((p) => p.id === row.id),
                  service = data.services.find((s) => s.id === row.id),
                  branch = data.branches.find((b) => b.id === row.id);
                const hours = data.schedules.filter((s) => s.professional_id === row.id);
                const canEdit =
                  write(primary) &&
                  (kind !== "professionals" ||
                    data.access.some((a) => a.branch_id === null && a.write) ||
                    hours.every((s) => write(s.branch_id)));
                return (
                  <tr key={row.id}>
                    <td>
                      <div className="font-semibold">{row.name}</div>
                      <div className="text-xs text-muted-foreground mt-1">
                        {kind === "branches"
                          ? branch?.identifier
                          : kind === "professionals"
                            ? person?.phone
                            : service?.specialty}
                      </div>
                    </td>
                    <td>
                      {kind === "branches" ? (
                        <>
                          {branch?.responsible_name || "—"}
                          <div className="text-xs text-muted-foreground">{branch?.phone}</div>
                        </>
                      ) : (
                        <>
                          {branchName(primary)}
                          {kind === "professionals" &&
                            [...new Set(hours.map((h) => h.branch_id))]
                              .filter((b) => b !== primary)
                              .map((b) => (
                                <div className="text-xs text-muted-foreground" key={b}>
                                  {branchName(b)}
                                </div>
                              ))}
                        </>
                      )}
                    </td>
                    <td>
                      {kind === "services" ? (
                        <>
                          {service?.duration_minutes} min
                          <div className="font-medium">{money(service?.price ?? 0)}</div>
                        </>
                      ) : kind === "branches" ? (
                        branch?.opening_hours || "—"
                      ) : (
                        <>
                          {person?.specialty || "—"}
                          {hours.map((h) => (
                            <div className="text-xs text-muted-foreground" key={h.id}>
                              {weekdays[h.weekday]} · {h.starts_at.slice(0, 5)}–
                              {h.ends_at.slice(0, 5)}
                            </div>
                          ))}
                        </>
                      )}
                    </td>
                    <td>
                      <span className={`status ${row.active ? "active" : "inactive"}`}>
                        {row.active ? "Ativo" : "Inativo"}
                      </span>
                    </td>
                    <td>
                      {canEdit && (
                        <Button
                          size="icon"
                          variant="ghost"
                          title={`Editar ${row.name}`}
                          aria-label={`Editar ${row.name}`}
                          onClick={() => setEditing(row.id)}
                        >
                          <Pencil />
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          icon={Building2}
          title={source.length ? "Nenhum resultado" : "Nenhum registro cadastrado"}
          text={
            source.length
              ? "Nenhum registro corresponde aos filtros selecionados."
              : "Os cadastros desta empresa aparecerão aqui."
          }
        />
      )}
      {filtered.length > 20 && (
        <div className="flex justify-end items-center gap-3 mt-4">
          <Button
            size="icon"
            variant="outline"
            aria-label="Página anterior"
            disabled={current === 0}
            onClick={() => setPage(current - 1)}
          >
            <ChevronLeft />
          </Button>
          <span className="text-sm">
            {current + 1} / {last + 1}
          </span>
          <Button
            size="icon"
            variant="outline"
            aria-label="Próxima página"
            disabled={current === last}
            onClick={() => setPage(current + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      )}
      {editing !== undefined && (
        <CatalogEditor
          kind={kind}
          tenant={tenant}
          data={data}
          id={editing}
          close={() => setEditing(undefined)}
          done={() => {
            setEditing(undefined);
            setNotice("Cadastro salvo com sucesso.");
          }}
        />
      )}
    </>
  );
}
