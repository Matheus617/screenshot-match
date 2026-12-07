import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { commissionInput } from "./products.schemas";
import { summarizeOwnerReport } from "./owner-report";

export const getOwnerReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(commissionInput)
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const allowed = await sb.rpc("can_access", { t: data.tenant_id, m: "reports", a: "read" });
    if (allowed.data !== true) return { allowed: false as const, report: null };
    const visits = await sb
      .from("appointments")
      .select("starts_at,status,price,service_name,professional_name,client_id")
      .eq("tenant_id", data.tenant_id)
      .gte("starts_at", `${data.from}T00:00:00`)
      .lt("starts_at", `${data.to}T00:00:00`)
      .limit(5000);
    if (visits.error) throw new Error("Não foi possível montar o relatório.");
    const financeAccess = await sb.rpc("can_access", { t: data.tenant_id, m: "finance", a: "read" });
    let finance = null;
    if (financeAccess.data === true) {
      const entries = await sb
        .from("financial_entries")
        .select("kind,status,amount")
        .eq("tenant_id", data.tenant_id)
        .gte("paid_at", data.from)
        .lt("paid_at", data.to)
        .limit(5000);
      if (!entries.error) finance = entries.data ?? [];
    }
    return { allowed: true as const, report: summarizeOwnerReport(visits.data ?? [], finance) };
  });
