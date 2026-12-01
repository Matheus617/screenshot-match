import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { accountSchema, entrySchema } from "./finance.schemas";

export const getFinance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenant_id: z.uuid() }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const branches = await sb.from("branches").select("id,name,active").eq("tenant_id", data.tenant_id).order("name");
    if (branches.error) throw new Error("Não foi possível consultar as unidades.");
    const access = await Promise.all(
      (branches.data ?? []).map(async (b) => {
        const [read, write] = await Promise.all(
          ["read", "write"].map((a) => sb.rpc("can_access", { t: data.tenant_id, m: "finance", a, b: b.id })),
        );
        return { ...b, read: read?.data === true, write: write?.data === true };
      }),
    );
    const visible = access.filter((b) => b.read);
    if (!visible.length) return { allowed: false, branches: [], accounts: [], entries: [], canEditAccounts: false };
    const [accounts, entries, accountWrite] = await Promise.all([
      sb.from("financial_accounts").select("*").eq("tenant_id", data.tenant_id).order("name"),
      sb.from("financial_entries").select("*").eq("tenant_id", data.tenant_id).order("due_date", { ascending: false }).limit(5000),
      sb.rpc("can_access", { t: data.tenant_id, m: "finance", a: "write" }),
    ]);
    if (accounts.error || entries.error) throw new Error("Não foi possível carregar o financeiro.");
    return {
      allowed: true,
      branches: visible,
      accounts: accounts.data ?? [],
      entries: entries.data ?? [],
      canEditAccounts: accountWrite.data === true,
    };
  });

export const saveAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(accountSchema)
  .handler(async ({ data, context }) => {
    const { id, ...record } = data;
    const t = context.supabase.from("financial_accounts");
    const r = id
      ? await t.update(record).eq("tenant_id", data.tenant_id).eq("id", id).select("id").single()
      : await t.insert(record).select("id").single();
    if (r.error) throw new Error("Não foi possível salvar a conta. Confira sua permissão.");
    return r.data;
  });

export const saveEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(entrySchema)
  .handler(async ({ data, context }) => {
    const { id, ...record } = data;
    const t = context.supabase.from("financial_entries");
    const r = id
      ? await t.update(record).eq("tenant_id", data.tenant_id).eq("id", id).select("id").single()
      : await t.insert(record).select("id").single();
    if (r.error) throw new Error("Não foi possível salvar o lançamento. Confira a unidade e sua permissão.");
    return r.data;
  });

export const settleEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ tenant_id: z.uuid(), id: z.uuid(), paid_at: z.iso.date(), payment_method: z.string().trim().max(60) }),
  )
  .handler(async ({ data, context }) => {
    const r = await context.supabase
      .from("financial_entries")
      .update({ status: "closed", paid_at: data.paid_at, payment_method: data.payment_method })
      .eq("tenant_id", data.tenant_id)
      .eq("id", data.id)
      .select("id");
    if (r.error || !r.data?.length) throw new Error("Não foi possível baixar o lançamento.");
    return { ok: true };
  });

export const deleteEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenant_id: z.uuid(), id: z.uuid() }))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.from("financial_entries").delete().eq("tenant_id", data.tenant_id).eq("id", data.id).select("id");
    if (r.error || !r.data?.length) throw new Error("Não foi possível excluir o lançamento.");
    return { ok: true };
  });

export const getEntryHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenant_id: z.uuid(), id: z.uuid() }))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("finance_history", { t: data.tenant_id, e: data.id });
    if (r.error) throw new Error("Não foi possível consultar o histórico.");
    return (r.data ?? []).map((h) => ({
      action: h.action,
      created_at: h.created_at,
      actor_name: h.actor_name,
      changed: changedFields(h.action, h.changes),
    }));
  });

const tracked = ["description", "amount", "due_date", "status", "paid_at", "payment_method", "category", "kind", "branch_id", "account_id"];
function changedFields(action: string, changes: unknown): string[] {
  if (action !== "UPDATE" || !changes || typeof changes !== "object") return [];
  const c = changes as { before?: Record<string, unknown> | null; after?: Record<string, unknown> | null };
  return tracked.filter((k) => JSON.stringify(c.before?.[k]) !== JSON.stringify(c.after?.[k]));
}
