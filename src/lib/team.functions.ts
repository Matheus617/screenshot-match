import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const tenantInput = z.object({ tenant_id: z.uuid() });
export const getTeam = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(tenantInput)
  .handler(async ({ data, context }) => {
    const access = await context.supabase.rpc("is_tenant_manager", { t: data.tenant_id });
    if (access.error || !access.data)
      throw new Error("Acesso exclusivo dos responsáveis pela empresa.");
    const [members, directory, modules, permissions, branches, invitations, audit] =
      await Promise.all([
        context.supabase
          .from("tenant_users")
          .select("*")
          .eq("tenant_id", data.tenant_id)
          .order("created_at"),
        context.supabase.rpc("team_directory", { t: data.tenant_id }),
        context.supabase
          .from("tenant_modules")
          .select("module_key,modules(name)")
          .eq("tenant_id", data.tenant_id)
          .eq("enabled", true),
        context.supabase.from("user_permissions").select("*").eq("tenant_id", data.tenant_id),
        context.supabase
          .from("branches")
          .select("id,name")
          .eq("tenant_id", data.tenant_id)
          .eq("active", true)
          .order("name"),
        context.supabase
          .from("invitations")
          .select("id,email,role,used_at,revoked_at,expires_at")
          .eq("tenant_id", data.tenant_id)
          .order("created_at", { ascending: false }),
        context.supabase
          .from("audit_logs")
          .select("id,actor_id,action,entity,created_at,changes")
          .eq("tenant_id", data.tenant_id)
          .order("created_at", { ascending: false })
          .limit(100),
      ]);
    if (
      [members, directory, modules, permissions, branches, invitations, audit].some((r) => r.error)
    )
      throw new Error("Não foi possível carregar a equipe.");
    return {
      members: (members.data ?? []).map((m) => ({
        ...m,
        person: directory.data?.find((p) => p.user_id === m.user_id),
      })),
      modules: modules.data ?? [],
      permissions: permissions.data ?? [],
      branches: branches.data ?? [],
      invitations: invitations.data ?? [],
      audit: audit.data ?? [],
    };
  });

export const updateTeamMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      tenant_id: z.uuid(),
      user_id: z.uuid(),
      role: z.enum(["admin", "receptionist", "professional", "finance"]),
      active: z.boolean(),
      permissions: z
        .array(
          z.object({
            module_key: z.string().min(1).max(50),
            action: z.enum(["read", "write", "manage"]),
            branch_id: z.uuid().nullable(),
            allowed: z.boolean(),
          }),
        )
        .max(500),
    }),
  )
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("save_team_member", {
      t: data.tenant_id,
      u: data.user_id,
      new_role: data.role,
      new_active: data.active,
      permissions: data.permissions,
    });
    if (result.error)
      throw new Error(
        "Não foi possível salvar. Confira a empresa, o cargo e os módulos contratados.",
      );
    return { ok: true };
  });

export const revokeTeamInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(tenantInput.extend({ id: z.uuid() }))
  .handler(async ({ data, context }) => {
    const access = await context.supabase.rpc("is_tenant_manager", { t: data.tenant_id });
    if (!access.data || access.error) throw new Error("Você não pode revogar este convite.");
    const result = await context.supabase
      .from("invitations")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("tenant_id", data.tenant_id)
      .is("used_at", null)
      .is("revoked_at", null)
      .select("id");
    if (result.error || !result.data?.length)
      throw new Error("Este convite não está mais disponível.");
    return { ok: true };
  });

export const recordLogout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const result = await context.supabase.rpc("record_session_access", { event: "LOGOUT" });
    if (result.error) throw new Error("Não foi possível registrar a saída.");
    return { ok: true };
  });
