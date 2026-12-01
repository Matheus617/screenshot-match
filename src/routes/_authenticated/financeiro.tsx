import { createFileRoute } from "@tanstack/react-router";
import { FinancePage, financeOptions } from "@/components/central/finance";
import { workspaceOptions } from "@/components/central/workspace";
import { pageHead } from "@/lib/central.schemas";
export const Route = createFileRoute("/_authenticated/financeiro")({
  head: () => pageHead("Financeiro", "Lançamentos, contas e indicadores financeiros da empresa."),
  loader: async ({ context }) => {
    const w = await context.queryClient.ensureQueryData(workspaceOptions);
    const t = w.memberships.find((m) => m.active && m.tenants?.status === "active")?.tenant_id;
    if (t) await context.queryClient.ensureQueryData(financeOptions(t));
  },
  component: FinancePage,
});
