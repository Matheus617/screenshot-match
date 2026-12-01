import { createFileRoute } from "@tanstack/react-router";
import { ProductsPage, productsOptions } from "@/components/central/products";
import { workspaceOptions } from "@/components/central/workspace";
import { pageHead } from "@/lib/central.schemas";
export const Route = createFileRoute("/_authenticated/produtos")({
  head: () => pageHead("Produtos", "Cadastro de produtos da sua empresa."),
  loader: async ({ context }) => {
    const w = await context.queryClient.ensureQueryData(workspaceOptions);
    const t = w.memberships.find((m) => m.active && m.tenants?.status === "active")?.tenant_id;
    if (t) await context.queryClient.ensureQueryData(productsOptions(t));
  },
  component: ProductsPage,
});
