import { OwnerReportPanel } from "./owner-report";
import { useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Building2,
  ArrowUpRight,
  Plus,
  Search,
  Users,
  Wallet,
  CheckCircle2,
  ArrowRight,
  Pencil,
  Mail,
  RefreshCw,
  ShieldCheck,
  Blocks,
  Clock,
  Copy,
  Check,
  ScrollText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { WorkspaceShell, workspaceOptions, platformOptions } from "./workspace";
import { LogoSettings, OnboardingChecklist } from "./identity";
import { PackagesSection, PackagePicker } from "./packages";
import { saveTenant, sendInvitation } from "@/lib/central.functions";
import { money, statusNames, roles } from "@/lib/central.schemas";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
type Tenant = Database["public"]["Tables"]["tenants"]["Row"];
type PlatformData = Awaited<ReturnType<typeof import("@/lib/central.functions").getPlatform>>;
export type PlatformView = "dashboard" | "companies" | "modules" | "users" | "audit" | "settings";
export function PlatformPage({ view }: { view: PlatformView }) {
  const { data: workspace } = useSuspenseQuery(workspaceOptions);
  const firstTenant = workspace.memberships.find((m) => m.active && m.tenants?.status === "active");
  const manages = !!firstTenant && ["owner", "admin"].includes(firstTenant.role);
  if (!workspace.isAdmin && view === "settings")
    return (
      <WorkspaceShell workspace={workspace} section="Configurações">
        <div className="page-heading">
          <div>
            <h1>Configurações</h1>
            <p>Preferências da sua empresa.</p>
          </div>
        </div>
        <div className="max-w-3xl">
          {firstTenant && manages ? (
            <LogoSettings tenantId={firstTenant.tenant_id} name={firstTenant.tenants?.name ?? ""} />
          ) : (
            <p className="text-muted-foreground">Apenas o proprietário ou administrador altera as configurações da empresa.</p>
          )}
        </div>
      </WorkspaceShell>
    );
  if (!workspace.isAdmin)
    return (
      <WorkspaceShell workspace={workspace}>
        <div className="page-heading">
          <div>
            <div className="eyebrow text-primary mb-3">Seu ambiente</div>
            <h1>Bem-vindo ao Sistema Central</h1>
            <p>
              {workspace.memberships.length
                ? "Sua empresa e seus acessos estão conectados."
                : "Seu acesso ainda não está vinculado a uma empresa."}
            </p>
          </div>
        </div>
        {firstTenant && manages && <OnboardingChecklist tenantId={firstTenant.tenant_id} />}
        {firstTenant &&
          workspace.operationalAccess?.some(
            (a) => a.tenantId === firstTenant.tenant_id && a.modules.some((m) => m.module === "reports" && m.allowed),
          ) && <OwnerReportPanel tenant={firstTenant.tenant_id} />}
        {workspace.memberships.length ? (
          <div className="grid md:grid-cols-2 gap-5">
            {workspace.memberships.map((m) => (
              <article className="metric" key={m.id}>
                <Building2 className="text-primary mb-4" />
                <h2 className="text-lg font-semibold">{m.tenants?.name}</h2>
                <p className="text-muted-foreground mt-2">{roles[m.role]}</p>
                {workspace.clientAccess.some((a) => a.tenantId === m.tenant_id && a.allowed) && (
                  <Button asChild className="mt-6">
                    <Link to="/clientes">
                      Abrir clientes
                      <ArrowRight />
                    </Link>
                  </Button>
                )}
                {m.active &&
                  ["owner", "admin"].includes(m.role) &&
                  m.tenants?.status === "active" && (
                    <Button asChild variant="outline" className="mt-6 ml-2">
                      <Link to="/equipe">
                        <ShieldCheck />
                        Gerenciar equipe
                      </Link>
                    </Button>
                  )}
              </article>
            ))}
          </div>
        ) : (
          <Empty
            icon={ShieldCheck}
            title="Aguardando ativação"
            text="Abra o convite enviado pelo responsável da sua empresa para vincular seu acesso."
          />
        )}
      </WorkspaceShell>
    );
  return <AdminPage view={view} />;
}
function AdminPage({ view }: { view: PlatformView }) {
  const { data: workspace } = useSuspenseQuery(workspaceOptions);
  const { data } = useSuspenseQuery(platformOptions);
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [editing, setEditing] = useState<Tenant | null | undefined>(undefined);
  const [invite, setInvite] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(1);
  const titles = {
    dashboard: ["Visão geral", "Acompanhe a evolução da sua plataforma em um só lugar."],
    companies: ["Empresas", "Gerencie as empresas e seus ambientes independentes."],
    modules: ["Módulos e contratos", "Configure as funcionalidades contratadas por cada empresa."],
    users: ["Usuários e convites", "Gerencie o acesso individual das equipes."],
    audit: ["Logs e auditoria", "Acompanhe as alterações registradas na plataforma."],
    settings: ["Configurações", "Preferências da plataforma e informações do ambiente."],
  };
  const title = titles[view];
  const filtered = data.tenants.filter(
    (t) =>
      (filter === "all" || t.status === filter) &&
      `${t.name} ${t.responsible_name} ${t.email}`.toLowerCase().includes(search.toLowerCase()),
  );
  const active = data.tenants.filter((t) => t.status === "active");
  const mrr = active.reduce((sum, t) => sum + Number(t.monthly_amount), 0);
  const totalSetup = data.tenants.reduce((sum, t) => sum + Number(t.setup_amount), 0);
  const refresh = () => qc.invalidateQueries({ queryKey: ["platform"] });
  return (
    <WorkspaceShell workspace={workspace} section={title[0] ?? "Visão geral"}>
      <div className="page-heading">
        <div>
          <div className="eyebrow text-muted-foreground mb-2">Plataforma / {title[0]}</div>
          <h1>{title[0]}</h1>
          <p>{title[1]}</p>
        </div>
        <div className="flex gap-2">
          {view === "dashboard" && (
            <Button
              variant="outline"
              onClick={() => void refresh()}
              aria-label="Atualizar dados"
              title="Atualizar dados"
            >
              <RefreshCw />
              Atualizar
            </Button>
          )}
          {(view === "dashboard" || view === "companies") && (
            <Button onClick={() => setEditing(null)}>
              <Plus />
              Nova empresa
            </Button>
          )}
        </div>
      </div>
      {notice && (
        <div
          role="status"
          className="bg-success-soft text-success px-4 py-3 rounded-md mb-6 text-sm"
        >
          {notice}
        </div>
      )}
      {view === "dashboard" && (
        <>
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-5">
            <Metric
              title="Empresas cadastradas"
              value={String(data.tenants.length)}
              detail="Ambientes na plataforma"
              icon={Building2}
            />
            <Metric
              title="Empresas ativas"
              value={String(active.length)}
              detail={`${data.tenants.filter((t) => t.status === "suspended").length} empresas suspensas`}
              icon={CheckCircle2}
              positive
            />
            <Metric
              title="Receita recorrente contratada"
              value={money(mrr)}
              detail="Mensalidades das empresas ativas"
              icon={Wallet}
            />
            <Metric
              title="Usuários das empresas"
              value={String(new Set(data.members.map((m) => m.user_id)).size)}
              detail="Acessos individuais vinculados"
              icon={Users}
            />
          </div>
          <div className="grid xl:grid-cols-[1.65fr_1fr] gap-8 mt-8">
            <section>
              <div className="section-bar mt-0">
                <h2>Empresas recentes</h2>
                <Button asChild variant="link" size="sm">
                  <Link to="/empresas">
                    Ver todas
                    <ArrowUpRight />
                  </Link>
                </Button>
              </div>
              <CompanyTable
                tenants={data.tenants.slice(0, 5)}
                data={data}
                edit={setEditing}
                invite={setInvite}
              />
            </section>
            <section className="border-l pl-0 xl:pl-8 border-border">
              <div className="section-bar mt-0">
                <h2>Resumo comercial</h2>
                <Wallet size={17} className="text-muted-foreground" />
              </div>
              <div className="py-5 border-b">
                <p className="text-xs text-muted-foreground">Implementação contratada</p>
                <p className="text-2xl font-semibold mt-2">{money(totalSetup)}</p>
              </div>
              <div className="py-5 border-b">
                <p className="text-xs text-muted-foreground">Módulos habilitados</p>
                <p className="text-2xl font-semibold mt-2">
                  {data.enabled.filter((m) => m.enabled).length}
                  <span className="text-xs font-normal text-muted-foreground ml-2">
                    contratações
                  </span>
                </p>
              </div>
              <div className="py-5">
                <p className="text-xs text-muted-foreground">Convites aguardando ativação</p>
                <p className="text-2xl font-semibold mt-2">
                  {
                    data.invitations.filter(
                      (i) => !i.used_at && !i.revoked_at && new Date(i.expires_at) > new Date(),
                    ).length
                  }
                </p>
              </div>
              <div className="bg-accent rounded-md p-4 flex gap-3 text-primary mt-3">
                <ShieldCheck size={20} className="shrink-0" />
                <p className="text-xs leading-relaxed">
                  Cada empresa possui um ambiente independente, com acesso restrito às pessoas
                  autorizadas.
                </p>
              </div>
            </section>
          </div>
          <div className="section-bar">
            <h2>Atividade recente</h2>
            <Button asChild variant="link" size="sm">
              <Link to="/auditoria">
                Ver auditoria
                <ArrowUpRight />
              </Link>
            </Button>
          </div>
          <AuditTable data={data} compact />
        </>
      )}
      {(view === "companies" || view === "modules") && (
        <>
          {view === "modules" && <PackagesSection data={data} />}
          <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
            <div className="flex gap-1 bg-muted p-1 rounded-md">
              {[
                ["all", "Todas"],
                ["active", "Ativas"],
                ["suspended", "Suspensas"],
              ].map(([key, label]) => (
                <Button
                  key={key}
                  size="sm"
                  variant={filter === key ? "outline" : "ghost"}
                  onClick={() => {
                    setFilter(key ?? "all");
                    setPage(1);
                  }}
                >
                  {label}
                </Button>
              ))}
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-3 text-muted-foreground size-4" />
              <Input
                placeholder="Buscar empresa…"
                aria-label="Buscar empresa"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9 h-10 bg-card"
              />
            </div>
          </div>
          <CompanyTable
            tenants={filtered.slice((page - 1) * 10, page * 10)}
            data={data}
            edit={setEditing}
            invite={setInvite}
            modulesView={view === "modules"}
          />
          <div className="flex justify-between mt-4 text-xs text-muted-foreground items-center">
            <span>{filtered.length} empresas</span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Anterior
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page * 10 >= filtered.length}
                onClick={() => setPage(page + 1)}
              >
                Próxima
              </Button>
            </div>
          </div>
        </>
      )}
      {view === "users" && (
        <>
          <div className="section-bar">
            <h2>Convites de acesso</h2>
            <Button
              disabled={!data.tenants.length}
              onClick={() => setInvite(data.tenants[0]?.id ?? null)}
            >
              <Mail />
              Convidar usuário
            </Button>
          </div>
          {data.invitations.length ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>E-mail</th>
                    <th>Empresa</th>
                    <th>Perfil</th>
                    <th>Situação</th>
                    <th>Validade</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.invitations.map((i) => (
                    <tr key={i.id}>
                      <td className="font-medium">{i.email}</td>
                      <td>{data.tenants.find((t) => t.id === i.tenant_id)?.name}</td>
                      <td>{roles[i.role]}</td>
                      <td>
                        <span className="status">
                          {i.used_at
                            ? "Aceito"
                            : i.revoked_at
                              ? "Revogado"
                              : new Date(i.expires_at) < new Date()
                                ? "Expirado"
                                : "Pendente"}
                        </span>
                      </td>
                      <td>{new Date(i.expires_at).toLocaleDateString("pt-BR")}</td>
                      <td>
                        {!i.used_at && !i.revoked_at && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={async () => {
                              if (!window.confirm("Revogar este convite?")) return;
                              const { error } = await supabase
                                .from("invitations")
                                .update({ revoked_at: new Date().toISOString() })
                                .eq("id", i.id);
                              if (error) setNotice("Não foi possível revogar o convite.");
                              else {
                                setNotice("Convite revogado.");
                                void refresh();
                              }
                            }}
                          >
                            Revogar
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
              text="Cadastre uma empresa e convide seu primeiro proprietário para iniciar a operação."
            />
          )}
          <div className="section-bar">
            <h2>Equipes vinculadas</h2>
          </div>
          {data.members.length ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Empresa</th>
                    <th>Perfil</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {data.members.map((m) => (
                    <tr key={m.id}>
                      <td>{data.tenants.find((t) => t.id === m.tenant_id)?.name}</td>
                      <td>{roles[m.role]}</td>
                      <td>
                        <span className={`status ${m.active ? "active" : ""}`}>
                          {m.active ? "Ativo" : "Inativo"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-muted-foreground text-sm py-6">
              Nenhum usuário vinculado a uma empresa.
            </p>
          )}
        </>
      )}
      {view === "audit" && <AuditTable data={data} />}
      {view === "settings" && (
        <div className="max-w-3xl">
          <section className="py-5 border-b">
            <h2 className="font-semibold text-lg">Ambiente da plataforma</h2>
            <dl className="grid grid-cols-2 gap-4 mt-6 text-sm">
              <dt className="text-muted-foreground">Infraestrutura</dt>
              <dd>Lovable Cloud</dd>
              <dt className="text-muted-foreground">Cadastro de usuários</dt>
              <dd>Somente por convite</dd>
              <dt className="text-muted-foreground">Cobrança</dt>
              <dd>Gestão administrativa externa</dd>
              <dt className="text-muted-foreground">Preferência visual</dt>
              <dd>Claro ou escuro, por usuário</dd>
            </dl>
          </section>
          <section className="py-7">
            <h2 className="font-semibold">Dados e retenção</h2>
            <p className="text-muted-foreground leading-relaxed mt-3 text-sm">
              Os períodos de retenção e as responsabilidades sobre os dados devem ser definidos nos
              contratos de cada empresa. A configuração de backups deve ser conferida no
              gerenciamento do Lovable Cloud.
            </p>
          </section>
        </div>
      )}
      {editing !== undefined && (
        <TenantDialog
          tenant={editing}
          data={data}
          close={() => setEditing(undefined)}
          saved={() => {
            setEditing(undefined);
            setNotice("Empresa e módulos salvos com sucesso.");
            void refresh();
          }}
        />
      )}
      {invite && (
        <InviteDialog
          tenantId={invite}
          data={data}
          close={() => setInvite(null)}
          saved={() => void refresh()}
        />
      )}
    </WorkspaceShell>
  );
}
function Metric({
  title,
  value,
  detail,
  icon: Icon,
  positive = false,
}: {
  title: string;
  value: string;
  detail: string;
  icon: typeof Building2;
  positive?: boolean;
}) {
  return (
    <article className="metric">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs text-muted-foreground font-medium">{title}</h2>
        <span className={`metric-icon ${positive ? "bg-success-soft text-success" : ""}`}>
          <Icon size={18} />
        </span>
      </div>
      <div className="metric-number">{value}</div>
      <div className="text-[10px] text-muted-foreground mt-3">{detail}</div>
    </article>
  );
}
export function Empty({
  icon: Icon,
  title,
  text,
}: {
  icon: typeof Building2;
  title: string;
  text: string;
}) {
  return (
    <div className="empty-state">
      <div className="empty-symbol">
        <Icon size={26} strokeWidth={1.5} />
      </div>
      <h3 className="font-semibold">{title}</h3>
      <p className="text-xs">{text}</p>
    </div>
  );
}
function CompanyTable({
  tenants,
  data,
  edit,
  invite,
  modulesView = false,
}: {
  tenants: Tenant[];
  data: PlatformData;
  edit: (t: Tenant) => void;
  invite: (id: string) => void;
  modulesView?: boolean;
}) {
  return (
    <div className="table-wrap">
      {!tenants.length ? (
        <Empty
          icon={Building2}
          title="Nenhuma empresa por aqui"
          text="Cadastre sua primeira empresa para criar um ambiente independente e configurar seus módulos."
        />
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Empresa</th>
              <th>Segmento</th>
              <th>Status</th>
              <th>{modulesView ? "Módulos contratados" : "Mensalidade"}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {tenants.map((t) => (
              <tr key={t.id}>
                <td>
                  <div className="flex gap-3 items-center">
                    <div className="size-9 rounded-md bg-accent text-primary grid place-items-center font-semibold text-xs shrink-0">
                      {t.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <p className="font-semibold whitespace-nowrap">{t.name}</p>
                      <p className="text-[10px] text-muted-foreground mt-1">{t.responsible_name}</p>
                    </div>
                  </div>
                </td>
                <td className="text-muted-foreground">
                  {t.segment === "beleza"
                    ? "Beleza"
                    : t.segment === "veterinaria"
                      ? "Veterinária"
                      : t.segment === "pet"
                        ? "Pet shop"
                        : "Outros"}
                </td>
                <td>
                  <span className={`status ${t.status}`}>
                    <span className="status-dot" />
                    {statusNames[t.status]}
                  </span>
                </td>
                <td>
                  {modulesView
                    ? `${data.enabled.filter((m) => m.tenant_id === t.id && m.enabled).length} módulos`
                    : money(t.monthly_amount)}
                </td>
                <td>
                  <div className="flex gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Editar ${t.name}`}
                      title="Editar empresa e módulos"
                      onClick={() => edit(t)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Convidar usuário para ${t.name}`}
                      title="Convidar usuário"
                      onClick={() => invite(t.id)}
                    >
                      <Mail />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
function AuditTable({ data, compact = false }: { data: PlatformData; compact?: boolean }) {
  const logs = compact ? data.audit.slice(0, 4) : data.audit;
  return (
    <div className="table-wrap">
      {logs.length ? (
        <table className="data-table">
          <thead>
            <tr>
              <th>Evento</th>
              <th>Empresa</th>
              <th>Registro</th>
              <th>Data e horário</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((a) => (
              <tr key={a.id}>
                <td>
                  <div className="flex items-center gap-2">
                    <span className="size-7 rounded-full bg-accent text-primary grid place-items-center">
                      <ScrollText size={13} />
                    </span>
                    {a.action === "INSERT"
                      ? "Cadastro criado"
                      : a.action === "UPDATE"
                        ? "Registro atualizado"
                        : a.action === "LOGIN"
                          ? "Entrada no sistema"
                          : a.action === "LOGOUT"
                            ? "Saída do sistema"
                            : "Registro removido"}
                  </div>
                </td>
                <td>{data.tenants.find((t) => t.id === a.tenant_id)?.name ?? "Plataforma"}</td>
                <td className="text-muted-foreground">
                  {{
                    tenants: "Empresa",
                    tenant_modules: "Módulo",
                    tenant_users: "Usuário",
                    user_permissions: "Permissão",
                    clients: "Cliente",
                    auth: "Acesso individual",
                  }[a.entity] ?? a.entity}
                </td>
                <td className="text-muted-foreground whitespace-nowrap">
                  {new Date(a.created_at).toLocaleString("pt-BR")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <Empty
          icon={Clock}
          title="Ainda não há atividades"
          text="As alterações importantes aparecerão aqui assim que sua operação começar."
        />
      )}
    </div>
  );
}
function TenantDialog({
  tenant,
  data,
  close,
  saved,
}: {
  tenant: Tenant | null;
  data: PlatformData;
  close: () => void;
  saved: () => void;
}) {
  const save = useServerFn(saveTenant);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mods, setMods] = useState(
    tenant
      ? data.enabled.filter((m) => m.tenant_id === tenant.id && m.enabled).map((m) => m.module_key)
      : data.modules.filter((m) => m.category === "core").map((m) => m.key),
  );
  const [step, setStep] = useState("company");
  const formRef = useRef<HTMLFormElement>(null);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await save({
        data: {
          ...(tenant ? { id: tenant.id } : {}),
          name: String(form.get("name")),
          responsible_name: String(form.get("responsible_name")),
          email: String(form.get("email")),
          phone: String(form.get("phone")),
          document: String(form.get("document")),
          segment: String(form.get("segment")),
          status: String(form.get("status")) as "active" | "suspended" | "inactive",
          setup_amount: Number(form.get("setup_amount")),
          monthly_amount: Number(form.get("monthly_amount")),
          due_day: Number(form.get("due_day")),
          notes: String(form.get("notes")),
          modules: mods,
        },
      });
      saved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent className="sm:max-w-[660px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tenant ? "Editar empresa" : "Nova empresa"}</DialogTitle>
          <DialogDescription>
            Configure o ambiente, o contrato e os módulos da empresa.
          </DialogDescription>
        </DialogHeader>
        <div className="flex border-b gap-2 mt-3">
          <Button
            type="button"
            variant={step === "company" ? "secondary" : "ghost"}
            onClick={() => setStep("company")}
          >
            Dados e contrato
          </Button>
          <Button
            type="button"
            variant={step === "modules" ? "secondary" : "ghost"}
            onClick={() => setStep("modules")}
          >
            Módulos
          </Button>
        </div>
        <form ref={formRef} onSubmit={submit}>
          <div className={step === "company" ? "" : "hidden"}>
            <div className="form-section">Identificação da empresa</div>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Nome da empresa" name="name" value={tenant?.name ?? ""} required />
              <Field
                label="Responsável"
                name="responsible_name"
                value={tenant?.responsible_name ?? ""}
                required
              />
              <Field
                label="E-mail"
                name="email"
                type="email"
                value={tenant?.email ?? ""}
                required
              />
              <Field label="Telefone" name="phone" value={tenant?.phone ?? ""} />
              <Field label="CNPJ ou CPF" name="document" value={tenant?.document ?? ""} />
              <label className="form-label">
                Segmento
                <select
                  className="form-select"
                  name="segment"
                  defaultValue={tenant?.segment ?? "beleza"}
                >
                  <option value="beleza">Beleza e barbearia</option>
                  <option value="veterinaria">Clínica veterinária</option>
                  <option value="pet">Pet shop</option>
                  <option value="outros">Outros segmentos</option>
                </select>
              </label>
            </div>
            <div className="form-section">Contrato comercial</div>
            <div className="grid sm:grid-cols-2 gap-4">
              <PackagePicker
                data={data}
                apply={(p) => {
                  setMods(p.modules);
                  const f = formRef.current;
                  for (const [k, v] of [["setup_amount", p.setup_amount], ["monthly_amount", p.monthly_amount]] as const) {
                    const el = f?.elements.namedItem(k);
                    if (el instanceof HTMLInputElement) el.value = String(v);
                  }
                }}
              />
              <Field
                label="Implementação (R$)"
                name="setup_amount"
                type="number"
                value={String(tenant?.setup_amount ?? 0)}
              />
              <Field
                label="Mensalidade (R$)"
                name="monthly_amount"
                type="number"
                value={String(tenant?.monthly_amount ?? 0)}
              />
              <Field
                label="Dia do vencimento"
                name="due_day"
                type="number"
                value={String(tenant?.due_day ?? 10)}
                max={31}
              />
              <label className="form-label">
                Situação
                <select
                  className="form-select"
                  name="status"
                  defaultValue={tenant?.status ?? "active"}
                >
                  <option value="active">Ativa</option>
                  <option value="suspended">Suspensa</option>
                  <option value="inactive">Inativa</option>
                </select>
              </label>
              <label className="form-label sm:col-span-2">
                Observações
                <Input name="notes" defaultValue={tenant?.notes ?? ""} />
              </label>
            </div>
          </div>
          <div className={step === "modules" ? "" : "hidden"}>
            <div className="form-section">Funcionalidades contratadas</div>
            <div className="grid sm:grid-cols-2 gap-3">
              {data.modules.map((m) => (
                <label
                  key={m.key}
                  className="flex items-center gap-3 p-3 border rounded-md cursor-pointer text-sm"
                >
                  <input
                    type="checkbox"
                    checked={mods.includes(m.key)}
                    onChange={(e) =>
                      setMods(e.target.checked ? [...mods, m.key] : mods.filter((k) => k !== m.key))
                    }
                    className="accent-primary size-4"
                  />
                  <span>
                    {m.name}
                    <span className="block text-[10px] text-muted-foreground mt-1">
                      {m.category === "core" ? "Núcleo comum" : "Módulo adicional"}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>
          {error && (
            <p role="alert" className="text-destructive text-xs mt-5">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-3 border-t pt-5 mt-6">
            <Button type="button" variant="outline" onClick={close}>
              Cancelar
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Salvando…" : "Salvar empresa"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
function Field({
  label,
  name,
  value,
  type = "text",
  required = false,
  max,
}: {
  label: string;
  name: string;
  value: string;
  type?: string;
  required?: boolean;
  max?: number;
}) {
  return (
    <label className="form-label">
      {label}
      <Input
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        {...(type === "number"
          ? { min: 0, step: name === "due_day" ? 1 : 0.01, ...(max ? { max } : {}) }
          : { minLength: required ? 2 : undefined })}
      />
    </label>
  );
}
export function InviteDialog({
  tenantId,
  data,
  close,
  saved,
  allowOwner = true,
}: {
  tenantId: string;
  data: Pick<PlatformData, "tenants">;
  close: () => void;
  saved: () => void;
  allowOwner?: boolean;
}) {
  const send = useServerFn(sendInvitation);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ url: string; emailSent: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    try {
      setResult(
        await send({
          data: {
            tenant_id: String(f.get("tenant_id")),
            email: String(f.get("email")),
            role: String(f.get("role")) as
              "owner" | "admin" | "receptionist" | "professional" | "finance",
            origin: window.location.origin,
          },
        }),
      );
      saved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível enviar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Convidar usuário</DialogTitle>
          <DialogDescription>
            O acesso será vinculado exclusivamente à empresa selecionada.
          </DialogDescription>
        </DialogHeader>
        {result ? (
          <div className="space-y-4 py-3">
            <CheckCircle2 className="text-success" />
            <p className="font-medium">
              {result.emailSent
                ? "Convite enviado por e-mail"
                : "Convite criado para uma conta existente"}
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Válido por 7 dias e para uma única utilização. Compartilhe apenas com o destinatário
              autorizado.
            </p>
            <Input value={result.url} readOnly aria-label="Link do convite" />
            <Button
              variant="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(result.url);
                setCopied(true);
              }}
            >
              {copied ? <Check /> : <Copy />}
              {copied ? "Copiado" : "Copiar link"}
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-5 mt-4">
            <label className="form-label">
              Empresa
              <select name="tenant_id" className="form-select" defaultValue={tenantId}>
                {data.tenants
                  .filter((t) => t.status === "active")
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="form-label">
              E-mail do usuário
              <Input
                name="email"
                type="email"
                required
                defaultValue={allowOwner ? data.tenants.find((t) => t.id === tenantId)?.email : ""}
              />
            </label>
            <label className="form-label">
              Perfil de acesso
              <select
                name="role"
                className="form-select"
                defaultValue={allowOwner ? "owner" : "receptionist"}
              >
                {Object.entries(roles)
                  .filter(([key]) => allowOwner || key !== "owner")
                  .map(([key, name]) => (
                    <option value={key} key={key}>
                      {name}
                    </option>
                  ))}
              </select>
            </label>
            {error && (
              <p role="alert" className="text-destructive text-xs">
                {error}
              </p>
            )}
            <div className="flex gap-3 justify-end">
              <Button type="button" variant="outline" onClick={close}>
                Cancelar
              </Button>
              <Button disabled={busy} type="submit">
                <Mail />
                {busy ? "Enviando…" : "Enviar convite"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
