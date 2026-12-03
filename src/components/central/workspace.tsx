import { useState, useEffect, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, queryOptions } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  LayoutDashboard,
  Building2,
  Blocks,
  Users,
  ScrollText,
  Settings,
  ChevronDown,
  Menu,
  LogOut,
  Sun,
  Moon,
  ShieldCheck,
  ChevronsLeft,
  ArrowUpRight,
  Scissors,
  UserRound,
  CalendarDays,
  Package,
  Wallet,
  Stethoscope,
  PawPrint,
  Percent,
  FileCheck2,
  LifeBuoy,
} from "lucide-react";
import { getWorkspace, getPlatform, saveTheme } from "@/lib/central.functions";
import { recordLogout } from "@/lib/team.functions";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Brand } from "./brand";
import { TenantLogo } from "./identity";
export const workspaceOptions = queryOptions({
  queryKey: ["workspace"],
  queryFn: () => getWorkspace(),
  staleTime: 30_000,
});
export const platformOptions = queryOptions({
  queryKey: ["platform"],
  queryFn: () => getPlatform(),
  staleTime: 15_000,
});
export type Workspace = Awaited<ReturnType<typeof getWorkspace>>;
export function WorkspaceShell({
  workspace,
  children,
  section = "Visão geral",
}: {
  workspace: Workspace;
  children: ReactNode;
  section?: string;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(workspace.preferences?.theme === "dark");
  const save = useServerFn(saveTheme);
  const logExit = useServerFn(recordLogout);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    return () => {
      document.documentElement.classList.remove("dark");
    };
  }, [dark]);
  async function toggleTheme() {
    const next = !dark;
    setDark(next);
    try {
      await save({ data: { theme: next ? "dark" : "light" } });
    } catch {
      setDark(!next);
    }
  }
  async function logout() {
    try {
      await logExit();
    } catch {
      /* Signing out must remain possible if audit is unavailable. */
    }
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }
  const adminLinks = [
    { to: "/dashboard" as const, label: "Visão geral", icon: LayoutDashboard },
    { to: "/empresas" as const, label: "Empresas", icon: Building2 },
    { to: "/modulos" as const, label: "Módulos e contratos", icon: Blocks },
    { to: "/usuarios" as const, label: "Usuários e convites", icon: Users },
    { to: "/auditoria" as const, label: "Logs e auditoria", icon: ScrollText },
  ];
  const tenantLinks = [
    { to: "/dashboard" as const, label: "Visão geral", icon: LayoutDashboard },
    ...(workspace.memberships.some(
      (m) => m.active && ["owner", "admin"].includes(m.role) && m.tenants?.status === "active",
    )
      ? [{ to: "/equipe" as const, label: "Equipe e permissões", icon: ShieldCheck }]
      : []),
    ...(workspace.clientAccess.some((a) => a.allowed)
      ? [
          { to: "/clientes" as const, label: "Clientes", icon: Users },
          { to: "/privacidade" as const, label: "Privacidade e LGPD", icon: FileCheck2 },
        ]
      : []),
    ...[
      { module: "branches", to: "/unidades" as const, label: "Unidades", icon: Building2 },
      {
        module: "professionals",
        to: "/profissionais" as const,
        label: "Profissionais",
        icon: UserRound,
      },
      { module: "services", to: "/servicos" as const, label: "Serviços", icon: Scissors },
      { module: "agenda", to: "/agenda" as const, label: "Agenda", icon: CalendarDays },
      { module: "animals", to: "/animais" as const, label: "Animais", icon: PawPrint },
      { module: "products", to: "/produtos" as const, label: "Produtos", icon: Package },
      { module: "reports", to: "/comissoes" as const, label: "Comissões", icon: Percent },
      { module: "finance", to: "/financeiro" as const, label: "Financeiro", icon: Wallet },
      { module: "clinical", to: "/prontuarios" as const, label: "Prontuários", icon: Stethoscope },
    ].filter((item) =>
      workspace.operationalAccess?.some((a) =>
        a.modules.some((m) => m.module === item.module && m.allowed),
      ),
    ),
  ];
  return (
    <div>
      {open && (
        <div
          className="fixed inset-0 bg-sidebar/50 z-20 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}
      <aside className={`app-sidebar ${open ? "open" : ""}`}>
        <div className="px-3">
          <Brand />
        </div>
        <div className="mt-10 mb-3 px-3 eyebrow text-sidebar-muted">
          {workspace.isAdmin ? "Administração da plataforma" : "Sua empresa"}
        </div>
        <nav className="space-y-1">
          {(workspace.isAdmin ? adminLinks : tenantLinks).map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeProps={{ className: "sidebar-link active" }}
              inactiveProps={{ className: "sidebar-link" }}
              activeOptions={{ exact: true }}
              onClick={() => setOpen(false)}
            >
              <item.icon />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto">
          <div className="border-t border-sidebar-muted/20 pt-5">
            <Link
              to="/configuracoes"
              className="sidebar-link"
              activeProps={{ className: "sidebar-link active" }}
            >
              <Settings />
              Configurações
            </Link>
            <Link
              to="/ajuda"
              className="sidebar-link"
              activeProps={{ className: "sidebar-link active" }}
            >
              <LifeBuoy />
              Ajuda
            </Link>
            <Button variant="ghost" className="sidebar-link w-full justify-start" onClick={logout}>
              <LogOut />
              Sair do sistema
            </Button>
          </div>
          <div className="mt-6 px-3 text-[10px] text-sidebar-muted flex items-center justify-between">
            <span>Sistema Central · v1.0</span>
            <ChevronsLeft size={14} />
          </div>
        </div>
      </aside>
      <div className="app-body">
        <header className="topbar">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              className="mobile-menu"
              aria-label="Abrir menu"
              onClick={() => setOpen(!open)}
            >
              <Menu />
            </Button>
            <TenantLogo tenantId={workspace.isAdmin ? undefined : workspace.memberships[0]?.tenant_id} />
            <div className="min-w-0">
              <div className="font-semibold text-sm truncate">
                {workspace.isAdmin
                  ? "Administração central"
                  : (workspace.memberships[0]?.tenants?.name ?? "Meu ambiente")}
              </div>
              <div className="text-[11px] text-muted-foreground mt-1">
                {workspace.isAdmin ? "Painel da plataforma" : section}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span className="status active hidden lg:inline-flex">
              <span className="status-dot" />
              Ambiente protegido
            </span>
            <Button
              variant="ghost"
              size="icon"
              title={dark ? "Usar modo claro" : "Usar modo escuro"}
              aria-label={dark ? "Usar modo claro" : "Usar modo escuro"}
              onClick={toggleTheme}
            >
              {dark ? <Sun /> : <Moon />}
            </Button>
            <div className="border-l pl-4 flex items-center gap-3">
              <div className="size-9 rounded-full bg-accent text-primary grid place-items-center text-xs font-semibold">
                {(workspace.profile?.display_name || "MC").slice(0, 2).toUpperCase()}
              </div>
              <div className="hidden md:block">
                <div className="text-xs font-semibold">
                  {workspace.profile?.display_name || "Minha conta"}
                </div>
                <div className="text-[10px] text-muted-foreground mt-1">
                  {workspace.isAdmin ? "Super administrador" : "Equipe da empresa"}
                </div>
              </div>
            </div>
          </div>
        </header>
        <main className="page-content">{children}</main>
        <footer className="px-9 pb-6 text-[10px] text-muted-foreground flex justify-between">
          <span>© {new Date().getFullYear()} Sistema Central Multiempresa</span>
          <span className="flex items-center gap-1">
            <ShieldCheck size={12} /> Acesso seguro
          </span>
        </footer>
      </div>
    </div>
  );
}
