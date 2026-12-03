import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getTenantIdentity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenant_id: z.uuid() }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const t = await sb.from("tenants").select("logo_path").eq("id", data.tenant_id).maybeSingle();
    const path = t.data?.logo_path;
    if (!path) return { logoUrl: null as string | null };
    const s = await sb.storage.from("tenant-logos").createSignedUrl(path, 3600);
    return { logoUrl: s.data?.signedUrl ?? null };
  });

export const setTenantLogo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenant_id: z.uuid(), path: z.string().max(300).nullable() }))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("set_tenant_logo", { t: data.tenant_id, path: data.path as string });
    if (r.error) throw new Error("Não foi possível atualizar o logotipo.");
    return { ok: true };
  });

const count = async (q: PromiseLike<{ count: number | null }>) => ((await q).count ?? 0) > 0;

export const getOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenant_id: z.uuid() }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const t = data.tenant_id;
    const manager = await sb.rpc("is_tenant_manager", { t });
    if (manager.data !== true) return null;
    const h = { count: "exact" as const, head: true };
    const [branch, hours, service, professional, team, terms, tenant] = await Promise.all([
      count(sb.from("branches").select("id", h).eq("tenant_id", t)),
      count(sb.from("branch_weekly_hours").select("branch_id", h).eq("tenant_id", t)),
      count(sb.from("services").select("id", h).eq("tenant_id", t)),
      count(sb.from("professionals").select("id", h).eq("tenant_id", t)),
      sb.from("tenant_users").select("user_id", h).eq("tenant_id", t).then((r) => (r.count ?? 0) > 1),
      count(sb.from("consent_terms").select("id", h).eq("tenant_id", t)),
      sb.from("tenants").select("logo_path").eq("id", t).maybeSingle(),
    ]);
    return [
      { key: "logo", label: "Enviar o logotipo da empresa", done: !!tenant.data?.logo_path, to: "/configuracoes" as const },
      { key: "branch", label: "Cadastrar a primeira unidade", done: branch, to: "/unidades" as const },
      { key: "hours", label: "Definir horários de funcionamento", done: hours, to: "/unidades" as const },
      { key: "service", label: "Cadastrar serviços", done: service, to: "/servicos" as const },
      { key: "professional", label: "Cadastrar profissionais", done: professional, to: "/profissionais" as const },
      { key: "team", label: "Convidar a equipe", done: team, to: "/equipe" as const },
      { key: "terms", label: "Cadastrar termo de consentimento (LGPD)", done: terms, to: "/privacidade" as const },
    ];
  });
