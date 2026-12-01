import { queryOptions } from "@tanstack/react-query";
import { getAgenda } from "./agenda.functions";
export type AgendaData = Awaited<ReturnType<typeof getAgenda>>;
export type Appointment = AgendaData["appointments"][number];
export const agendaOptions = (tenant_id: string, from: string, to: string, branch_id?: string) =>
  queryOptions({
    queryKey: ["agenda", tenant_id, from, to, branch_id ?? "default"],
    queryFn: () =>
      getAgenda({ data: { tenant_id, from, to, ...(branch_id ? { branch_id } : {}) } }),
    staleTime: 10_000,
  });
