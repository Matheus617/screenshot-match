import { createFileRoute } from "@tanstack/react-router";
import { CommissionsPage } from "@/components/central/commissions";
import { workspaceOptions } from "@/components/central/workspace";
import { pageHead } from "@/lib/central.schemas";
export const Route = createFileRoute("/_authenticated/comissoes")({
  head: () => pageHead("Comissões", "Comissões por profissional da sua empresa."),
  loader: ({ context }) => context.queryClient.ensureQueryData(workspaceOptions),
  component: CommissionsPage,
});
