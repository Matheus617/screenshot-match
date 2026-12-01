import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import type { ReactNode } from "react";
const f = vi.hoisted(() => ({ save: vi.fn(), invalidate: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/team.functions", () => ({
  updateTeamMember: f.save,
  getTeam: vi.fn(),
  revokeTeamInvitation: vi.fn(),
}));
vi.mock("@/components/central/workspace", () => ({
  workspaceOptions: { queryKey: ["workspace"] },
  WorkspaceShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/central/platform", () => ({
  Empty: () => <div>Sem dados</div>,
  InviteDialog: () => <div>Convite</div>,
}));
vi.mock("@tanstack/react-query", () => ({
  queryOptions: (v: unknown) => v,
  useQueryClient: () => ({ invalidateQueries: f.invalidate }),
  useSuspenseQuery: (o: { queryKey: string[] }) => ({
    data: o.queryKey[0] === "workspace" ? workspace : team,
  }),
}));
const owner = "00000000-0000-4000-8000-000000000001";
const employee = "00000000-0000-4000-8000-000000000002";
const tenant = "00000000-0000-4000-8000-000000000003";
const workspace = {
  userId: owner,
  memberships: [
    {
      id: "m1",
      tenant_id: tenant,
      role: "owner",
      active: true,
      tenants: { id: tenant, name: "Empresa Ana", status: "active" },
    },
  ],
};
const team = {
  members: [
    {
      id: "m1",
      user_id: owner,
      role: "owner",
      active: true,
      person: { display_name: "Ana", email: "ana@test.dev" },
    },
    {
      id: "m2",
      user_id: employee,
      role: "receptionist",
      active: true,
      person: { display_name: "Bruna", email: "bruna@test.dev" },
    },
  ],
  modules: [{ module_key: "clients", modules: { name: "Clientes" } }],
  permissions: [],
  branches: [],
  invitations: [],
  audit: [],
};
import { TeamPage } from "@/components/central/team";
beforeEach(() => {
  vi.clearAllMocks();
  f.save.mockResolvedValue({ ok: true });
  f.invalidate.mockResolvedValue(undefined);
});
afterEach(cleanup);
describe("Usuários só conseguem acessar os módulos autorizados", () => {
  it("A proprietária bloqueia a consulta de clientes da recepcionista pela tela de equipe", async () => {
    render(<TeamPage />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Bruna" }));
    fireEvent.change(screen.getByLabelText("Clientes: Consultar"), { target: { value: "deny" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar funcionário" }));
    await waitFor(() =>
      expect(f.save).toHaveBeenCalledWith({
        data: {
          tenant_id: tenant,
          user_id: employee,
          role: "receptionist",
          active: true,
          permissions: [{ module_key: "clients", action: "read", branch_id: null, allowed: false }],
        },
      }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Funcionário e permissões salvos.");
  });
  it("A proprietária suspende a recepcionista pela tela de equipe", async () => {
    render(<TeamPage />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Bruna" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Acesso ativo" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar funcionário" }));
    await waitFor(() =>
      expect(f.save).toHaveBeenCalledWith({
        data: {
          tenant_id: tenant,
          user_id: employee,
          role: "receptionist",
          active: false,
          permissions: [],
        },
      }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Funcionário e permissões salvos.");
  });
});
