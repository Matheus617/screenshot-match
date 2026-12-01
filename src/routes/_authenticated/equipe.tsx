import { createFileRoute } from "@tanstack/react-router";
import { TeamPage } from "@/components/central/team";
import { workspaceOptions } from "@/components/central/workspace";
import { teamOptions } from "@/lib/team-options";
import { pageHead } from "@/lib/central.schemas";
export const Route = createFileRoute("/_authenticated/equipe")({
  head: () =>
    pageHead(
      "Equipe e permissões",
      "Funcionários, convites, permissões e acessos da sua empresa no Sistema Central.",
    ),
  loader: async ({ context }) => {
    const w = await context.queryClient.ensureQueryData(workspaceOptions);
    const member = w.memberships.find(
      (m) => m.active && ["owner", "admin"].includes(m.role) && m.tenants?.status === "active",
    );
    if (member) await context.queryClient.ensureQueryData(teamOptions(member.tenant_id));
  },
  component: TeamPage,
});
