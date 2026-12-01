import { createFileRoute } from "@tanstack/react-router";
import { ClinicalPage, clinicalOptions } from "@/components/central/clinical";
import { workspaceOptions } from "@/components/central/workspace";
import { pageHead } from "@/lib/central.schemas";
export const Route = createFileRoute("/_authenticated/prontuarios")({
  head: () => pageHead("Prontuários", "Prontuários, anamneses, sessões e documentos clínicos."),
  loader: async ({ context }) => {
    const w = await context.queryClient.ensureQueryData(workspaceOptions);
    const t = w.memberships.find((m) => m.active && m.tenants?.status === "active")?.tenant_id;
    if (t) await context.queryClient.ensureQueryData(clinicalOptions(t));
  },
  component: ClinicalPage,
});
