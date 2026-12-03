import { createFileRoute } from "@tanstack/react-router";
import { ConsentPage, consentOptions } from "@/components/central/consent";
import { workspaceOptions } from "@/components/central/workspace";
import { pageHead } from "@/lib/central.schemas";
export const Route = createFileRoute("/_authenticated/privacidade")({
  head: () => pageHead("Privacidade e LGPD", "Termos de consentimento e registros dos clientes."),
  loader: async ({ context }) => {
    const w = await context.queryClient.ensureQueryData(workspaceOptions);
    const t = w.memberships.find((m) => m.active && m.tenants?.status === "active")?.tenant_id;
    if (t) await context.queryClient.ensureQueryData(consentOptions(t));
  },
  component: ConsentPage,
});
