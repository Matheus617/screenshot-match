import { useState } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Mail, Pencil, RefreshCw, Search, ShieldCheck, Users, ScrollText, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { teamOptions, type TeamData } from "@/lib/team-options";
import { revokeTeamInvitation } from "@/lib/team.functions";
import { roles } from "@/lib/central.schemas";
import { WorkspaceShell, workspaceOptions } from "./workspace";
import { Empty, InviteDialog } from "./platform";
import { MemberEditor } from "./member-editor";

export function TeamPage() {
  const { data: w } = useSuspenseQuery(workspaceOptions);
  const companies = w.memberships.filter(
    (m) => m.active && ["owner", "admin"].includes(m.role) && m.tenants?.status === "active",
  );
  const [selected, setSelected] = useState("");
  const current = companies.find((m) => m.tenant_id === selected) ?? companies[0];
  return (
    <WorkspaceShell workspace={w} section="Equipe e permissões">
      <div className="page-heading">
        <div>
          <div className="eyebrow text-primary mb-2">Sua empresa</div>
          <h1>Equipe e permissões</h1>
          <p>{current?.tenants?.name ?? "Gestão de acessos"}</p>
        </div>
        {companies.length > 1 && (
          <label className="form-label">
            Empresa
            <select
              className="form-select"
              value={current?.tenant_id ?? ""}
              onChange={(e) => setSelected(e.target.value)}
            >
              {companies.map((m) => (
                <option key={m.id} value={m.tenant_id}>
                  {m.tenants?.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {current?.tenants ? (
        <TeamPanel
          key={current.tenant_id}
          tenant={current.tenant_id}
          companies={[current.tenants]}
          viewer={w.userId}
        />
      ) : (
        <Empty
          icon={ShieldCheck}
          title="Acesso restrito"
          text="Esta área está disponível para os responsáveis de empresas ativas."
        />
      )}
    </WorkspaceShell>
  );
}
function TeamPanel({
  tenant,
  companies,
  viewer,
}: {
  tenant: string;
  companies: Parameters<typeof InviteDialog>[0]["data"]["tenants"];
  viewer: string;
}) {
  const { data } = useSuspenseQuery(teamOptions(tenant));
  const qc = useQueryClient();
  const revoke = useServerFn(revokeTeamInvitation);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [editing, setEditing] = useState<TeamData["members"][number] | null>(null);
  const [invite, setInvite] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["team", tenant] }),
      qc.invalidateQueries({ queryKey: ["workspace"] }),
      qc.invalidateQueries({ queryKey: ["clients", tenant] }),
      qc.invalidateQueries({ queryKey: ["platform"] }),
    ]);
  };
  const members = data.members.filter(
    (m) =>
      (filter === "all" || (filter === "active" ? m.active : !m.active)) &&
      `${m.person?.display_name ?? ""} ${m.person?.email ?? ""} ${roles[m.role] ?? ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <>
      <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
        <div className="text-sm text-muted-foreground">
          {data.members.filter((m) => m.active).length} pessoas ativas ·{" "}
          {
            data.invitations.filter(
              (i) => !i.used_at && !i.revoked_at && new Date(i.expires_at) > new Date(),
            ).length
          }{" "}
          convites pendentes
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Atualizar equipe"
            title="Atualizar equipe"
            onClick={() => void refresh()}
          >
            <RefreshCw />
          </Button>
          <Button onClick={() => setInvite(true)}>
            <Mail />
            Convidar funcionário
          </Button>
        </div>
      </div>
      {notice && (
        <p role="status" className="bg-success-soft text-success p-3 rounded-md mb-4 text-sm">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive mb-4 text-sm">
          {error}
        </p>
      )}
      <Tabs defaultValue="members">
        <TabsList className="mb-6 flex-wrap h-auto">
          <TabsTrigger value="members">
            <Users className="size-4" />
            Funcionários
          </TabsTrigger>
          <TabsTrigger value="invites">
            <Mail className="size-4" />
            Convites
          </TabsTrigger>
          <TabsTrigger value="audit">
            <ScrollText className="size-4" />
            Acessos e alterações
          </TabsTrigger>
        </TabsList>
        <TabsContent value="members">
          <div className="flex flex-wrap gap-3 justify-between mb-4">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
              <Input
                aria-label="Buscar funcionário"
                className="pl-9"
                placeholder="Buscar por nome, e-mail ou cargo…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              aria-label="Situação dos funcionários"
              className="form-select sm:w-48"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">Todos</option>
              <option value="active">Ativos</option>
              <option value="inactive">Suspensos</option>
            </select>
          </div>
          {members.length ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Funcionário</th>
                    <th>Cargo</th>
                    <th>Situação</th>
                    <th>Permissões individuais</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <p className="font-semibold">
                          {m.person?.display_name || m.person?.email || "Usuário"}
                          {m.user_id === viewer ? " (você)" : ""}
                        </p>
                        {m.person?.display_name && (
                          <p className="text-xs text-muted-foreground mt-1">{m.person.email}</p>
                        )}
                      </td>
                      <td>{roles[m.role]}</td>
                      <td>
                        <span className={`status ${m.active ? "active" : "suspended"}`}>
                          {m.active ? "Ativo" : "Suspenso"}
                        </span>
                      </td>
                      <td>
                        {data.permissions.filter((p) => p.user_id === m.user_id).length ||
                          "Padrão do cargo"}
                      </td>
                      <td>
                        {m.role !== "owner" && m.user_id !== viewer && (
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Editar cargo e permissões"
                            aria-label={`Editar ${m.person?.display_name || m.person?.email || "funcionário"}`}
                            onClick={() => setEditing(m)}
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
              icon={Users}
              title="Nenhum funcionário encontrado"
              text="Não há pessoas correspondentes à busca."
            />
          )}
        </TabsContent>
        <TabsContent value="invites">
          {data.invitations.length ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Destinatário</th>
                    <th>Cargo</th>
                    <th>Situação</th>
                    <th>Validade</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.invitations.map((i) => (
                    <tr key={i.id}>
                      <td>{i.email}</td>
                      <td>{roles[i.role]}</td>
                      <td>
                        {i.used_at
                          ? "Aceito"
                          : i.revoked_at
                            ? "Revogado"
                            : new Date(i.expires_at) <= new Date()
                              ? "Expirado"
                              : "Pendente"}
                      </td>
                      <td>{new Date(i.expires_at).toLocaleDateString("pt-BR")}</td>
                      <td>
                        {!i.used_at && !i.revoked_at && new Date(i.expires_at) > new Date() && (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Revogar convite para ${i.email}`}
                            title="Revogar convite"
                            disabled={busy === i.id}
                            onClick={async () => {
                              if (!window.confirm("Revogar este convite?")) return;
                              setBusy(i.id);
                              setError("");
                              try {
                                await revoke({ data: { tenant_id: tenant, id: i.id } });
                                setNotice("Convite revogado.");
                                await refresh();
                              } catch (e) {
                                setError(
                                  e instanceof Error ? e.message : "Não foi possível revogar.",
                                );
                              } finally {
                                setBusy(null);
                              }
                            }}
                          >
                            <Ban />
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
              icon={Mail}
              title="Nenhum convite enviado"
              text="Sua equipe ainda não tem convites registrados."
            />
          )}
        </TabsContent>
        <TabsContent value="audit">
          {data.audit.length ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Evento</th>
                    <th>Responsável</th>
                    <th>Registro</th>
                    <th>Data e horário</th>
                  </tr>
                </thead>
                <tbody>
                  {data.audit.map((a) => (
                    <tr key={a.id}>
                      <td>
                        {{
                          LOGIN: "Entrada no sistema",
                          LOGOUT: "Saída do sistema",
                          INSERT: "Cadastro criado",
                          UPDATE: "Registro atualizado",
                          DELETE: "Registro removido",
                        }[a.action] ?? a.action}
                      </td>
                      <td>
                        {data.members.find((m) => m.user_id === a.actor_id)?.person?.display_name ||
                          data.members.find((m) => m.user_id === a.actor_id)?.person?.email ||
                          "Administração da plataforma"}
                      </td>
                      <td>
                        {{
                          auth: "Acesso",
                          tenant_users: "Funcionário",
                          user_permissions: "Permissão",
                          clients: "Cliente",
                          tenants: "Empresa",
                          tenant_modules: "Módulo",
                        }[a.entity] ?? a.entity}
                      </td>
                      <td className="whitespace-nowrap">
                        {new Date(a.created_at).toLocaleString("pt-BR")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              icon={ScrollText}
              title="Nenhuma atividade registrada"
              text="Não há registros recentes nesta empresa."
            />
          )}
          <p className="text-xs text-muted-foreground mt-4">
            {data.audit.length} registros mais recentes
          </p>
        </TabsContent>
      </Tabs>
      {editing && (
        <MemberEditor
          member={editing}
          data={data}
          tenant={tenant}
          close={() => setEditing(null)}
          saved={() => {
            setEditing(null);
            setNotice("Funcionário e permissões salvos.");
            void refresh();
          }}
        />
      )}
      {invite && (
        <InviteDialog
          tenantId={tenant}
          data={{ tenants: companies }}
          allowOwner={false}
          close={() => setInvite(false)}
          saved={() => void refresh()}
        />
      )}
    </>
  );
}
