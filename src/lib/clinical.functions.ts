import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { entrySchema, fileProblem, questionSchema, responseSchema, templateSchema } from "./clinical.schemas";

const tenantInput = z.object({ tenant_id: z.uuid() });
type Person = { id: string; name: string; branch_id?: string };

export const getClinical = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(tenantInput)
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const t = data.tenant_id;
    const [branches, member, module] = await Promise.all([
      sb.from("branches").select("id,name,active").eq("tenant_id", t).order("name"),
      sb.from("tenant_users").select("role").eq("tenant_id", t).eq("user_id", context.userId).maybeSingle(),
      sb.from("tenant_modules").select("enabled").eq("tenant_id", t).eq("module_key", "clinical").maybeSingle(),
    ]);
    const enabled = module.data?.enabled === true;
    const isOwner = member.data?.role === "owner";
    const access = await Promise.all(
      (branches.data ?? []).map(async (b) => {
        const [read, write] = await Promise.all(
          ["read", "write"].map((a) => sb.rpc("can_access", { t, m: "clinical", a, b: b.id })),
        );
        return { ...b, read: read?.data === true, write: write?.data === true };
      }),
    );
    const visible = access.filter((b) => b.read);
    if (!visible.length)
      return { allowed: false, enabled, isOwner, branches: [], templates: [], clients: [] as Person[], professionals: [] as Person[] };
    const [templates, people] = await Promise.all([
      sb.from("anamnesis_templates").select("*").eq("tenant_id", t).order("name"),
      sb.rpc("clinical_people", { t }),
    ]);
    if (templates.error || people.error) throw new Error("Não foi possível carregar o módulo clínico.");
    const p = (people.data ?? {}) as { clients?: Person[]; professionals?: Person[] };
    return {
      allowed: true,
      enabled,
      isOwner,
      branches: visible,
      templates: (templates.data ?? []).map((tp) => ({ ...tp, questions: z.array(questionSchema).catch([]).parse(tp.questions) })),
      clients: p.clients ?? [],
      professionals: p.professionals ?? [],
    };
  });

export const setOwnClinicalAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenant_id: z.uuid(), allowed: z.boolean() }))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("set_own_clinical_access", { t: data.tenant_id, allowed: data.allowed });
    if (r.error) throw new Error("Não foi possível alterar sua autorização clínica.");
    return { ok: true };
  });

export const saveTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(templateSchema)
  .handler(async ({ data, context }) => {
    const { id, ...record } = data;
    const tb = context.supabase.from("anamnesis_templates");
    const r = id
      ? await tb.update({ ...record, updated_at: new Date().toISOString() }).eq("tenant_id", data.tenant_id).eq("id", id).select("id").single()
      : await tb.insert(record).select("id").single();
    if (r.error) throw new Error("Não foi possível salvar o modelo. Confira sua autorização clínica.");
    return r.data;
  });

export const getRecord = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenant_id: z.uuid(), client_id: z.uuid() }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const logged = await sb.rpc("log_clinical_view", { t: data.tenant_id, c: data.client_id });
    if (logged.error) throw new Error("Acesso clínico não autorizado.");
    const scope = <T extends { eq: (k: string, v: string) => T }>(q: T) => q.eq("tenant_id", data.tenant_id).eq("client_id", data.client_id);
    const [responses, entries, documents, visits] = await Promise.all([
      scope(sb.from("anamnesis_responses").select("*")).order("created_at", { ascending: false }).limit(500),
      scope(sb.from("clinical_entries").select("*")).order("entry_date", { ascending: false }).limit(500),
      scope(sb.from("clinical_documents").select("id,branch_id,category,name,mime_type,size_bytes,created_at")).order("created_at", { ascending: false }).limit(500),
      scope(sb.from("appointments").select("id,branch_id,starts_at,service_name,professional_name,status")).order("starts_at", { ascending: false }).limit(200),
    ]);
    if (responses.error || entries.error || documents.error) throw new Error("Não foi possível carregar o prontuário.");
    return {
      responses: (responses.data ?? []).map((r) => ({
        ...r,
        questions: z.array(questionSchema).catch([]).parse(r.questions),
        answers: (r.answers ?? {}) as Record<string, string | number | boolean | string[] | null>,
      })),
      entries: entries.data ?? [],
      documents: documents.data ?? [],
      visits: visits.data ?? [],
    };
  });

export const saveResponse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(responseSchema)
  .handler(async ({ data, context }) => {
    const r = await context.supabase.from("anamnesis_responses").insert(data).select("id").single();
    if (r.error) throw new Error("Não foi possível salvar a anamnese. Confira a unidade, a visita e sua autorização.");
    return r.data;
  });

export const saveClinicalEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(entrySchema)
  .handler(async ({ data, context }) => {
    const { id, ...record } = data;
    const tb = context.supabase.from("clinical_entries");
    const r = id
      ? await tb.update(record).eq("tenant_id", data.tenant_id).eq("id", id).select("id").single()
      : await tb.insert(record).select("id").single();
    if (r.error) throw new Error("Não foi possível salvar o registro. Confira a unidade e sua autorização.");
    return r.data;
  });

export const uploadClinicalDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => {
    if (!(d instanceof FormData)) throw new Error("Envio inválido");
    const file = d.get("file");
    if (!(file instanceof File)) throw new Error("Escolha um arquivo");
    const problem = fileProblem(file);
    if (problem) throw new Error(problem);
    return {
      ...z
        .object({ tenant_id: z.uuid(), branch_id: z.uuid(), client_id: z.uuid(), category: z.enum(["document", "exam"]) })
        .parse(Object.fromEntries(["tenant_id", "branch_id", "client_id", "category"].map((k) => [k, d.get(k)]))),
      file,
    };
  })
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const safe = data.file.name.replace(/[^\w.\-]+/g, "_").slice(-80) || "arquivo";
    const path = `${data.tenant_id}/${data.branch_id}/${data.client_id}/${crypto.randomUUID()}-${safe}`;
    const up = await sb.storage.from("clinical-documents").upload(path, data.file, { contentType: data.file.type });
    if (up.error) throw new Error("Não foi possível enviar o arquivo. Confira a unidade e sua autorização.");
    const r = await sb
      .from("clinical_documents")
      .insert({
        tenant_id: data.tenant_id,
        branch_id: data.branch_id,
        client_id: data.client_id,
        category: data.category,
        name: data.file.name.slice(0, 200),
        storage_path: path,
        mime_type: data.file.type,
        size_bytes: data.file.size,
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (r.error) throw new Error("O arquivo foi enviado, mas não foi possível registrá-lo no prontuário.");
    return r.data;
  });

export const getDocumentUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenant_id: z.uuid(), id: z.uuid() }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const doc = await sb.from("clinical_documents").select("storage_path,client_id").eq("tenant_id", data.tenant_id).eq("id", data.id).maybeSingle();
    if (doc.error || !doc.data) throw new Error("Documento indisponível.");
    await sb.rpc("log_clinical_view", { t: data.tenant_id, c: doc.data.client_id });
    const url = await sb.storage.from("clinical-documents").createSignedUrl(doc.data.storage_path, 60);
    if (url.error) throw new Error("Não foi possível abrir o documento.");
    return { url: url.data.signedUrl };
  });
