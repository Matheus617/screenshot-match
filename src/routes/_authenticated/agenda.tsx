import { createFileRoute } from "@tanstack/react-router";
import { AgendaPage } from "@/components/central/agenda";
import { workspaceOptions } from "@/components/central/workspace";
import { agendaOptions } from "@/lib/agenda-options";
import { agendaRange } from "@/lib/agenda.schemas";
import { pageHead } from "@/lib/central.schemas";
export const Route = createFileRoute("/_authenticated/agenda")({
  head: () =>
    pageHead(
      "Agenda",
      "Visitas, horários e atendimentos por profissional, sala e unidade no Sistema Central.",
    ),
  loader: async ({ context }) => {
    const w = await context.queryClient.ensureQueryData(workspaceOptions);
    const tenant = w.memberships.find((m) => m.active && m.tenants?.status === "active")?.tenant_id;
    if (tenant) {
      const range = agendaRange(new Date(), "day");
      await context.queryClient.ensureQueryData(agendaOptions(tenant, range.from, range.to));
    }
  },
  component: AgendaPage,
});
