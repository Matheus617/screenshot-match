import { createFileRoute } from "@tanstack/react-router";
import { AnimalsPage, animalsOptions } from "@/components/central/animals";
import { workspaceOptions } from "@/components/central/workspace";
import { pageHead } from "@/lib/central.schemas";
export const Route = createFileRoute("/_authenticated/animais")({
  head: () => pageHead("Animais e tutores", "Cadastro de animais vinculados aos tutores."),
  loader: async ({ context }) => {
    const w = await context.queryClient.ensureQueryData(workspaceOptions);
    const t = w.memberships.find((m) => m.active && m.tenants?.status === "active")?.tenant_id;
    if (t) await context.queryClient.ensureQueryData(animalsOptions(t));
  },
  component: AnimalsPage,
});
