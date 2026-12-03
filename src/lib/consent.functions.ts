import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { consentSchema, termSchema } from "./consent.schemas";

export const getConsentTerms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenant_id: z.uuid() }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const [terms, manager, clients] = await Promise.all([
      sb.from("consent_terms").select("id,term_key,version,title,body,active,created_at").eq("tenant_id", data.tenant_id).order("created_at", { ascending: false }),
      sb.rpc("is_tenant_manager", { t: data.tenant_id }),
      sb.from("clients").select("id,name,phone").eq("tenant_id", data.tenant_id).eq("archived", false).order("name").limit(500),
    ]);
    if (terms.error) throw new Error("Não foi possível carregar os termos.");
    return { terms: terms.data ?? [], isManager: manager.data === true, clients: clients.data ?? [] };
  });

export const saveConsentTerm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(termSchema)
  .handler(async ({ data, context }) => {
    const r = await context.supabase.from("consent_terms").insert({ tenant_id: data.tenant_id, title: data.title, body: data.body, ...(data.term_key ? { term_key: data.term_key } : {}) }).select("id").single();
    if (r.error) throw new Error("Não foi possível salvar o termo. Apenas proprietário ou administrador pode alterar termos.");
    return r.data;
  });

export const setConsentTermActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenant_id: z.uuid(), id: z.uuid(), active: z.boolean() }))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.from("consent_terms").update({ active: data.active }).eq("tenant_id", data.tenant_id).eq("id", data.id).select("id");
    if (r.error || !r.data?.length) throw new Error("Não foi possível alterar o termo.");
    return { ok: true };
  });

export const getClientConsents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenant_id: z.uuid(), client_id: z.uuid() }))
  .handler(async ({ data, context }) => {
    const r = await context.supabase
      .from("client_consents")
      .select("id,term_id,term_key,term_version,term_title,term_body,status,method,notes,recorded_at,recorded_by")
      .eq("tenant_id", data.tenant_id)
      .eq("client_id", data.client_id)
      .order("recorded_at", { ascending: false });
    if (r.error) throw new Error("Não foi possível carregar os consentimentos.");
    const ids = [...new Set((r.data ?? []).map((x) => x.recorded_by).filter(Boolean))] as string[];
    const people = ids.length ? await context.supabase.from("profiles").select("id,display_name").in("id", ids) : { data: [] };
    const names = new Map((people.data ?? []).map((p) => [p.id, p.display_name]));
    return (r.data ?? []).map((x) => ({ ...x, recorded_by_name: names.get(x.recorded_by ?? "") || "Equipe" }));
  });

export const recordConsent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(consentSchema)
  .handler(async ({ data, context }) => {
    const r = await context.supabase.from("client_consents").insert({ ...data, term_key: data.term_id /* substituído pelo gatilho */ }).select("id").single();
    if (r.error) throw new Error(r.error.message.includes("vigente") ? "Este termo foi atualizado. Use a versão vigente." : "Não foi possível registrar. Confira sua permissão sobre este cliente.");
    return r.data;
  });
