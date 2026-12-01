import { createFileRoute } from "@tanstack/react-router";
import { CatalogPage } from "@/components/central/catalog";
import { workspaceOptions } from "@/components/central/workspace";
import { catalogOptions } from "@/lib/catalog-options";
import { pageHead } from "@/lib/central.schemas";
export const Route = createFileRoute("/_authenticated/profissionais")({
  head: () =>
    pageHead(
      "Profissionais",
      "Profissionais, especialidades e horários por unidade no Sistema Central.",
    ),
  loader: async ({ context }) => {
    const w = await context.queryClient.ensureQueryData(workspaceOptions);
    const t = w.memberships.find((m) => m.active && m.tenants?.status === "active")?.tenant_id;
    if (t) await context.queryClient.ensureQueryData(catalogOptions(t, "professionals"));
  },
  component: () => <CatalogPage kind="professionals" />,
});
