import { queryOptions } from "@tanstack/react-query";
import { getTeam } from "./team.functions";
export type TeamData = Awaited<ReturnType<typeof getTeam>>;
export const teamOptions = (tenant_id: string) =>
  queryOptions({
    queryKey: ["team", tenant_id],
    queryFn: () => getTeam({ data: { tenant_id } }),
    staleTime: 10_000,
  });
