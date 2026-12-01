import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { branchSchema, serviceSchema, professionalSchema, catalogInput } from "./catalog.schemas";

export const getCatalog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(catalogInput)
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const branches = await sb
      .from("branches")
      .select("*")
      .eq("tenant_id", data.tenant_id)
      .order("name");
    if (branches.error) throw new Error("Não foi possível consultar as unidades.");
    const scopeIds: (string | null)[] = [null, ...(branches.data ?? []).map((b) => b.id)];
    const access = await Promise.all(
      scopeIds.map(async (branch_id) => {
        const [read, write] = await Promise.all(
          ["read", "write"].map((a) =>
            sb.rpc("can_access", {
              t: data.tenant_id,
              m: data.kind,
              a,
              ...(branch_id ? { b: branch_id } : {}),
            }),
          ),
        );
        return { branch_id, read: read?.data === true, write: write?.data === true };
      }),
    );
    if (!access.some((a) => a.read))
      return {
        allowed: false,
        branches: [],
        professionals: [],
        services: [],
        schedules: [],
        access: [],
      };
    const [professionals, services, schedules] = await Promise.all([
      data.kind === "professionals"
        ? sb.from("professionals").select("*").eq("tenant_id", data.tenant_id).order("name")
        : Promise.resolve({ data: [], error: null }),
      data.kind === "services"
        ? sb.from("services").select("*").eq("tenant_id", data.tenant_id).order("name")
        : Promise.resolve({ data: [], error: null }),
      data.kind === "professionals"
        ? sb
            .from("professional_schedules")
            .select("*")
            .eq("tenant_id", data.tenant_id)
            .order("weekday")
            .order("starts_at")
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (professionals.error || services.error || schedules.error)
      throw new Error("Não foi possível carregar o cadastro.");
    return {
      allowed: true,
      branches: branches.data ?? [],
      professionals: professionals.data ?? [],
      services: services.data ?? [],
      schedules: schedules.data ?? [],
      access,
    };
  });
export const saveBranch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(branchSchema)
  .handler(async ({ data, context }) => {
    const { id, ...record } = data;
    const result = id
      ? await context.supabase
          .from("branches")
          .update(record)
          .eq("tenant_id", data.tenant_id)
          .eq("id", id)
          .select("id")
          .single()
      : await context.supabase.from("branches").insert(record).select("id").single();
    if (result.error) throw new Error("Não foi possível salvar a unidade. Confira sua permissão.");
    return result.data;
  });
export const saveService = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(serviceSchema)
  .handler(async ({ data, context }) => {
    const branch = await context.supabase
      .from("branches")
      .select("id")
      .eq("tenant_id", data.tenant_id)
      .eq("id", data.branch_id)
      .eq("active", true)
      .maybeSingle();
    if (!branch.data) throw new Error("Selecione uma unidade ativa disponível.");
    const { id, ...record } = data;
    const result = id
      ? await context.supabase
          .from("services")
          .update(record)
          .eq("tenant_id", data.tenant_id)
          .eq("id", id)
          .select("id")
          .single()
      : await context.supabase.from("services").insert(record).select("id").single();
    if (result.error) throw new Error("Não foi possível salvar o serviço. Confira sua permissão.");
    return result.data;
  });
export const saveProfessional = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(professionalSchema)
  .handler(async ({ data, context }) => {
    const { id, tenant_id, schedules, ...record } = data;
    const result = id
      ? await context.supabase.rpc("save_professional", { t: tenant_id, p: id, record, schedules })
      : await context.supabase.rpc("create_professional", { t: tenant_id, record, schedules });
    if (result.error)
      throw new Error(
        "Não foi possível salvar. Confira as unidades autorizadas e os horários de atendimento.",
      );
    return result.data;
  });
