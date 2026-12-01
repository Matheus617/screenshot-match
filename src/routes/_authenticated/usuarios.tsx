import { createFileRoute } from "@tanstack/react-router";
import { PlatformPage } from "@/components/central/platform";
import { workspaceOptions, platformOptions } from "@/components/central/workspace";
import { pageHead } from "@/lib/central.schemas";
export const Route = createFileRoute("/_authenticated/usuarios")({
  head: () =>
    pageHead(
      "Usuários e convites",
      "Usuários e convites da plataforma Sistema Central Multiempresa.",
    ),
  loader: async ({ context }) => {
    const workspace = await context.queryClient.ensureQueryData(workspaceOptions);
    if (workspace.isAdmin) await context.queryClient.ensureQueryData(platformOptions);
  },
  component: () => <PlatformPage view="users" />,
});
