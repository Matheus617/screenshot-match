import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { productSchema, commissionInput, summarizeCommissions } from "./products.schemas";

export const getProducts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenant_id: z.uuid() }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const branches = await sb
      .from("branches")
      .select("id,name,active")
      .eq("tenant_id", data.tenant_id)
      .order("name");
    if (branches.error) throw new Error("Não foi possível consultar as unidades.");
    const access = await Promise.all(
      (branches.data ?? []).map(async (b) => {
        const [read, write] = await Promise.all(
          ["read", "write"].map((a) =>
            sb.rpc("can_access", { t: data.tenant_id, m: "products", a, b: b.id }),
          ),
        );
        return { ...b, read: read?.data === true, write: write?.data === true };
      }),
    );
    const visible = access.filter((b) => b.read);
    if (!visible.length) return { allowed: false, branches: [], products: [] };
    const products = await sb
      .from("products")
      .select("*")
      .eq("tenant_id", data.tenant_id)
      .order("name");
    if (products.error) throw new Error("Não foi possível carregar os produtos.");
    return { allowed: true, branches: visible, products: products.data ?? [] };
  });
export const saveProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(productSchema)
  .handler(async ({ data, context }) => {
    const { id, ...record } = data;
    const result = id
      ? await context.supabase
          .from("products")
          .update(record)
          .eq("tenant_id", data.tenant_id)
          .eq("id", id)
          .select("id")
          .single()
      : await context.supabase.from("products").insert(record).select("id").single();
    if (result.error)
      throw new Error("Não foi possível salvar o produto. Confira a unidade e sua permissão.");
    return result.data;
  });
export const getVisitProducts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenant_id: z.uuid(), appointment_id: z.uuid(), branch_id: z.uuid() }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const [sold, available, enabled] = await Promise.all([
      sb
        .from("appointment_products")
        .select("id,product_name,quantity,unit_price,commission_percent")
        .eq("tenant_id", data.tenant_id)
        .eq("appointment_id", data.appointment_id)
        .order("created_at"),
      sb.rpc("sale_products", { t: data.tenant_id, b: data.branch_id }),
      sb
        .from("tenant_modules")
        .select("enabled")
        .eq("tenant_id", data.tenant_id)
        .eq("module_key", "products")
        .maybeSingle(),
    ]);
    if (sold.error || available.error)
      throw new Error("Não foi possível carregar os produtos da visita.");
    return {
      enabled: enabled.data?.enabled === true,
      sold: sold.data ?? [],
      available: available.data ?? [],
    };
  });
export const addVisitProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      tenant_id: z.uuid(),
      appointment_id: z.uuid(),
      product_id: z.uuid(),
      quantity: z.number().int().min(1).max(999),
    }),
  )
  .handler(async ({ data, context }) => {
    // branch, professional and price fields are placeholders replaced by the database trigger.
    const result = await context.supabase
      .from("appointment_products")
      .insert({ ...data, branch_id: data.tenant_id, professional_id: data.tenant_id })
      .select("id")
      .single();
    if (result.error) throw new Error("Não foi possível adicionar o produto a esta visita.");
    return result.data;
  });
export const removeVisitProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenant_id: z.uuid(), id: z.uuid() }))
  .handler(async ({ data, context }) => {
    const result = await context.supabase
      .from("appointment_products")
      .delete()
      .eq("tenant_id", data.tenant_id)
      .eq("id", data.id)
      .select("id");
    if (result.error || !result.data?.length)
      throw new Error("Não foi possível remover o produto.");
    return { ok: true };
  });
export const getCommissions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(commissionInput)
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const allowed = await sb.rpc("can_access", { t: data.tenant_id, m: "reports", a: "read" });
    if (allowed.data !== true) return { allowed: false, rows: [] };
    const visits = await sb
      .from("appointments")
      .select("id,professional_id,professional_name,price,commission_percent")
      .eq("tenant_id", data.tenant_id)
      .eq("status", "completed")
      .gte("starts_at", `${data.from}T00:00:00`)
      .lt("starts_at", `${data.to}T00:00:00`)
      .limit(5000);
    if (visits.error) throw new Error("Não foi possível calcular as comissões.");
    const ids = (visits.data ?? []).map((v) => v.id);
    const sales = [];
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = await sb
        .from("appointment_products")
        .select("appointment_id,professional_id,unit_price,quantity,commission_percent")
        .eq("tenant_id", data.tenant_id)
        .in("appointment_id", ids.slice(i, i + 200));
      if (chunk.error) throw new Error("Não foi possível calcular as comissões.");
      sales.push(...(chunk.data ?? []));
    }
    return { allowed: true, rows: summarizeCommissions(visits.data ?? [], sales) };
  });
