import { queryOptions } from "@tanstack/react-query";
import { getCatalog } from "./catalog.functions";
import type { CatalogKind } from "./catalog.schemas";
export type CatalogData = Awaited<ReturnType<typeof getCatalog>>;
export const catalogOptions = (tenant_id: string, kind: CatalogKind) =>
  queryOptions({
    queryKey: ["catalog", tenant_id, kind],
    queryFn: () => getCatalog({ data: { tenant_id, kind } }),
    staleTime: 10_000,
  });
