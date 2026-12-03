import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { tenantSchema, inviteSchema, clientSchema } from "./central.schemas";
import { z } from "zod";

export const getWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const accessLog = await context.supabase.rpc("record_session_access", { event: "LOGIN" });
    if (accessLog.error) throw new Error("Não foi possível registrar seu acesso.");
    const [global, profile, memberships, preferences] = await Promise.all([
      context.supabase.rpc("is_super_admin"),
      context.supabase.from("profiles").select("*").eq("id", context.userId).single(),
      context.supabase.from("tenant_users").select("*,tenants(*)").eq("user_id", context.userId),
      context.supabase
        .from("user_preferences")
        .select("*")
        .eq("user_id", context.userId)
        .maybeSingle(),
    ]);
    if (global.error || memberships.error) throw new Error("Não foi possível carregar seu acesso.");
    const clientAccess = await Promise.all(
      (memberships.data ?? []).map(async (member) => {
        const result = await context.supabase.rpc("can_access", {
          t: member.tenant_id,
          m: "clients",
          a: "read",
        });
        const scoped =
          result.data === true
            ? []
            : ((
                await context.supabase
                  .from("user_permissions")
                  .select("branch_id")
                  .eq("tenant_id", member.tenant_id)
                  .eq("user_id", context.userId)
                  .eq("module_key", "clients")
                  .eq("action", "read")
                  .eq("allowed", true)
                  .not("branch_id", "is", null)
              ).data ?? []);
        const branchAccess = await Promise.all(
          scoped.map(async (p) =>
            p.branch_id
              ? (
                  await context.supabase.rpc("can_access", {
                    t: member.tenant_id,
                    m: "clients",
                    a: "read",
                    b: p.branch_id,
                  })
                ).data === true
              : false,
          ),
        );
        return {
          tenantId: member.tenant_id,
          allowed: result.data === true || branchAccess.some(Boolean),
        };
      }),
    );
    const operationalAccess = await Promise.all(
      (memberships.data ?? []).map(async (member) => {
        const branches = await context.supabase
          .from("branches")
          .select("id")
          .eq("tenant_id", member.tenant_id);
        const modules = await Promise.all(
          ["branches", "professionals", "services", "agenda", "products", "reports", "animals", "finance", "clinical"].map(async (module) => {
            const scopes = [null, ...(branches.data ?? []).map((b) => b.id)];
            const reads = await Promise.all(
              scopes.map((b) =>
                context.supabase.rpc("can_access", {
                  t: member.tenant_id,
                  m: module,
                  a: "read",
                  ...(b ? { b } : {}),
                }),
              ),
            );
            let allowed = reads.some((r) => r.data === true);
            // Owners see the clinical entry so they can explicitly opt in to clinical access.
            if (!allowed && module === "clinical" && member.role === "owner") {
              const enabled = await context.supabase
                .from("tenant_modules")
                .select("enabled")
                .eq("tenant_id", member.tenant_id)
                .eq("module_key", "clinical")
                .maybeSingle();
              allowed = enabled.data?.enabled === true;
            }
            return { module, allowed };
          }),
        );
        return { tenantId: member.tenant_id, modules };
      }),
    );
    return {
      operationalAccess,
      isAdmin: global.data === true,
      profile: profile.data,
      memberships: memberships.data ?? [],
      preferences: preferences.data,
      userId: context.userId,
      clientAccess,
    };
  });
export const getPlatform = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: admin } = await context.supabase.rpc("is_super_admin");
    if (!admin) throw new Error("Acesso exclusivo da administração da plataforma.");
    const [tenants, modules, enabled, members, audit, invitations, packages] = await Promise.all([
      context.supabase.from("tenants").select("*").order("created_at", { ascending: false }),
      context.supabase.from("modules").select("*").order("category"),
      context.supabase.from("tenant_modules").select("*"),
      context.supabase.from("tenant_users").select("*"),
      context.supabase
        .from("audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50),
      context.supabase
        .from("invitations")
        .select("id,tenant_id,email,role,expires_at,used_at,revoked_at,created_at")
        .order("created_at", { ascending: false })
        .limit(100),
      context.supabase.from("commercial_packages").select("*").order("name"),
    ]);
    if (
      tenants.error ||
      modules.error ||
      enabled.error ||
      members.error ||
      audit.error ||
      invitations.error
    )
      throw new Error("Não foi possível carregar a plataforma.");
    return {
      tenants: tenants.data ?? [],
      modules: modules.data ?? [],
      enabled: enabled.data ?? [],
      members: members.data ?? [],
      audit: audit.data ?? [],
      invitations: invitations.data ?? [],
      packages: packages.data ?? [],
    };
  });
export const saveTenant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(tenantSchema)
  .handler(async ({ data, context }) => {
    const { modules, id, ...record } = data;
    const { data: saved, error } = id
      ? await context.supabase.from("tenants").update(record).eq("id", id).select().single()
      : await context.supabase.from("tenants").insert(record).select().single();
    if (error || !saved)
      throw new Error("Não foi possível salvar a empresa. Verifique sua autorização.");
    const catalog = await context.supabase.from("modules").select("key");
    const result = await context.supabase.from("tenant_modules").upsert(
      (catalog.data ?? []).map((m) => ({
        tenant_id: saved.id,
        module_key: m.key,
        enabled: modules.includes(m.key),
      })),
    );
    if (result.error) throw new Error("Empresa salva; não foi possível atualizar os módulos.");
    return saved;
  });
export const sendInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(inviteSchema)
  .handler(async ({ data, context }) => {
    const [{ data: global }, { data: manager }] = await Promise.all([
      context.supabase.rpc("is_super_admin"),
      context.supabase.rpc("is_tenant_manager", { t: data.tenant_id }),
    ]);
    if (!global && !manager) throw new Error("Você não pode convidar usuários para esta empresa.");
    if (data.role === "owner" && !global)
      throw new Error("Somente a plataforma pode convidar o primeiro proprietário.");
    const { data: tenant } = await context.supabase
      .from("tenants")
      .select("status")
      .eq("id", data.tenant_id)
      .single();
    if (!tenant || tenant.status !== "active") throw new Error("A empresa precisa estar ativa.");
    const { getRequest } = await import("@tanstack/react-start/server");
    const request = getRequest();
    // The editor proxy can rewrite both request.url and Origin. Only this
    // project's exact editor/preview addresses are allowed as proxy aliases.
    const requestOrigin = request.headers.get("origin") ?? new URL(request.url).origin;
    const publicPreviewOrigin =
      "https://id-preview--1a0cea30-8a95-46c6-99d9-838801983e53.lovable.app";
    const editorOrigin = "https://1a0cea30-8a95-46c6-99d9-838801983e53.lovableproject.com";
    const inviteOrigin = new URL(data.origin);
    if (
      !["https:", "http:"].includes(inviteOrigin.protocol) ||
      (inviteOrigin.origin !== requestOrigin &&
        inviteOrigin.origin !== editorOrigin &&
        inviteOrigin.origin !== publicPreviewOrigin) ||
      inviteOrigin.username ||
      inviteOrigin.password
    )
      throw new Error("Origem do convite inválida.");
    const token = crypto.randomUUID() + crypto.randomUUID();
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    const hash = Array.from(new Uint8Array(bytes))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: inv, error } = await supabaseAdmin
      .from("invitations")
      .insert({
        tenant_id: data.tenant_id,
        email: data.email.toLowerCase(),
        role: data.role,
        token_hash: hash,
        invited_by: context.userId,
      })
      .select("id")
      .single();
    if (error || !inv) throw new Error("Não foi possível criar o convite.");
    // Recipients must open the public app, never the editor-only sandbox host.
    const returnOrigin =
      inviteOrigin.origin === editorOrigin ? publicPreviewOrigin : inviteOrigin.origin;
    const inviteUrl = `${returnOrigin}/invite?token=${encodeURIComponent(token)}`;
    const result = await supabaseAdmin.auth.admin.inviteUserByEmail(data.email, {
      redirectTo: inviteUrl,
    });
    if (result.error) {
      if (
        result.error.code === "email_exists" ||
        result.error.message.toLowerCase().includes("already")
      )
        return { url: inviteUrl, emailSent: false };
      await supabaseAdmin
        .from("invitations")
        .update({ revoked_at: new Date().toISOString() })
        .eq("id", inv.id);
      throw new Error("Não foi possível enviar o convite. Tente novamente.");
    }
    return { url: inviteUrl, emailSent: true };
  });
export const redeemInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ token: z.string().min(32) }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("accept_invitation", { token: data.token });
    if (error)
      throw new Error("Convite inválido, expirado, já utilizado ou destinado a outro e-mail.");
    return { ok: true };
  });
export const getClients = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenant_id: z.uuid() }))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("can_access", {
      t: data.tenant_id,
      m: "clients",
      a: "read",
    });
    if (!allowed) {
      const scoped = await context.supabase
        .from("user_permissions")
        .select("branch_id")
        .eq("tenant_id", data.tenant_id)
        .eq("user_id", context.userId)
        .eq("module_key", "clients")
        .eq("action", "read")
        .eq("allowed", true)
        .not("branch_id", "is", null);
      const access = await Promise.all(
        (scoped.data ?? []).map(async (p) =>
          p.branch_id
            ? (
                await context.supabase.rpc("can_access", {
                  t: data.tenant_id,
                  m: "clients",
                  a: "read",
                  b: p.branch_id,
                })
              ).data === true
            : false,
        ),
      );
      if (!access.some(Boolean))
        throw new Error("Você não tem acesso ao módulo de clientes desta empresa.");
    }
    const result = await context.supabase
      .from("clients")
      .select("*")
      .eq("tenant_id", data.tenant_id)
      .eq("archived", false)
      .order("name")
      .limit(100);
    if (result.error) throw new Error("Não foi possível carregar os clientes.");
    return result.data;
  });
export const saveClient = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(clientSchema)
  .handler(async ({ data, context }) => {
    const { id, ...record } = data;
    const duplicate = await context.supabase
      .from("clients")
      .select("id")
      .eq("tenant_id", record.tenant_id)
      .eq("phone", record.phone)
      .eq("archived", false);
    if (duplicate.data?.some((c) => c.id !== id))
      throw new Error("Já existe um cliente com este telefone. Revise o cadastro existente.");
    const result = id
      ? await context.supabase
          .from("clients")
          .update(record)
          .eq("id", id)
          .eq("tenant_id", record.tenant_id)
      : await context.supabase.from("clients").insert(record);
    if (result.error)
      throw new Error("Não foi possível salvar o cliente. Verifique seus dados e permissões.");
    return { ok: true };
  });
export const saveTheme = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ theme: z.enum(["light", "dark"]) }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("user_preferences")
      .upsert({ user_id: context.userId, theme: data.theme });
    if (error) throw new Error("Não foi possível salvar sua preferência.");
    return { ok: true };
  });

const packageSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2, "Informe o nome.").max(120),
  description: z.string().trim().max(500).default(""),
  setup_amount: z.number().min(0),
  monthly_amount: z.number().min(0),
  modules: z.array(z.string().max(40)).max(50),
  active: z.boolean(),
});
export const savePackage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(packageSchema)
  .handler(async ({ data, context }) => {
    const { id, ...record } = data;
    const tb = context.supabase.from("commercial_packages");
    const r = id ? await tb.update(record).eq("id", id).select("id").single() : await tb.insert(record).select("id").single();
    if (r.error) throw new Error(r.error.code === "23505" ? "Já existe um pacote com esse nome." : "Não foi possível salvar o pacote.");
    return r.data;
  });
