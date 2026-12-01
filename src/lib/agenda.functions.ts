import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  agendaInput,
  appointmentSchema,
  appointmentStatuses,
  hoursSchema,
  resourceSchema,
} from "./agenda.schemas";

export const getAgenda = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(agendaInput)
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const branchResult = await sb
      .from("branches")
      .select("id,name,active")
      .eq("tenant_id", data.tenant_id)
      .order("name");
    if (branchResult.error) throw new Error("Não foi possível consultar as unidades.");
    const permissions = await Promise.all(
      (branchResult.data ?? []).map(async (b) => {
        const [read, write, manageHours] = await Promise.all([
          sb.rpc("can_access", { t: data.tenant_id, m: "agenda", a: "read", b: b.id }),
          sb.rpc("can_access", { t: data.tenant_id, m: "agenda", a: "write", b: b.id }),
          sb.rpc("can_access", { t: data.tenant_id, m: "branches", a: "write", b: b.id }),
        ]);
        return {
          ...b,
          read: read.data === true,
          write: write.data === true,
          manageHours: manageHours.data === true,
        };
      }),
    );
    const branches = permissions.filter((b) => b.read);
    const branch = data.branch_id
      ? branches.find((b) => b.id === data.branch_id)
      : (branches.find((b) => b.active) ?? branches[0]);
    if (!branch)
      return {
        branches,
        branch: null,
        appointments: [],
        resources: resourceSchema.parse({
          professionals: [],
          services: [],
          clients: [],
          schedules: [],
        }),
        hours: [],
      };
    const [resource, hours] = await Promise.all([
      sb.rpc("agenda_resources", { t: data.tenant_id, b: branch.id }),
      sb
        .from("branch_weekly_hours")
        .select("*")
        .eq("tenant_id", data.tenant_id)
        .eq("branch_id", branch.id)
        .order("weekday")
        .order("starts_at"),
    ]);
    if (resource.error || hours.error)
      throw new Error("Não foi possível carregar a disponibilidade.");
    const first = await sb
      .from("appointments")
      .select("*")
      .eq("tenant_id", data.tenant_id)
      .eq("branch_id", branch.id)
      .gte("starts_at", `${data.from}T00:00:00`)
      .lt("starts_at", `${data.to}T00:00:00`)
      .order("starts_at")
      .order("id")
      .range(0, 999);
    if (first.error) throw new Error("Não foi possível carregar a agenda.");
    const appointments = first.data ?? [];
    let length = appointments.length;
    while (length === 1000) {
      const next = await sb
        .from("appointments")
        .select("*")
        .eq("tenant_id", data.tenant_id)
        .eq("branch_id", branch.id)
        .gte("starts_at", `${data.from}T00:00:00`)
        .lt("starts_at", `${data.to}T00:00:00`)
        .order("starts_at")
        .order("id")
        .range(appointments.length, appointments.length + 999);
      if (next.error) throw new Error("Não foi possível carregar a agenda completa.");
      length = next.data?.length ?? 0;
      appointments.push(...(next.data ?? []));
    }
    return {
      branches,
      branch,
      appointments,
      resources: resourceSchema.parse(resource.data),
      hours: hours.data ?? [],
    };
  });
function appointmentError(code: string, message: string) {
  if (code === "23P01")
    return "Horário ocupado: o profissional ou a sala já possui uma visita nesse intervalo.";
  if (message.includes("horário de atendimento"))
    return "Este horário está fora da disponibilidade do profissional nesta unidade.";
  if (message.includes("funcionamento"))
    return "Este horário está fora do funcionamento da unidade.";
  return "Não foi possível salvar a visita. Confira os cadastros ativos e sua permissão de acesso.";
}
export const saveAppointment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(appointmentSchema)
  .handler(async ({ data, context }) => {
    const { id, ...record } = data;
    // Placeholder derived values are always replaced by the database validation trigger.
    const result = id
      ? await context.supabase
          .from("appointments")
          .update(record)
          .eq("tenant_id", data.tenant_id)
          .eq("id", id)
          .select("*")
          .single()
      : await context.supabase
          .from("appointments")
          .insert({ ...record, ends_at: record.starts_at, duration_minutes: 1 })
          .select("*")
          .single();
    if (result.error) throw new Error(appointmentError(result.error.code, result.error.message));
    return result.data;
  });
export const changeAppointmentStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ tenant_id: z.uuid(), id: z.uuid(), status: z.enum(appointmentStatuses) }),
  )
  .handler(async ({ data, context }) => {
    const result = await context.supabase
      .from("appointments")
      .update({ status: data.status })
      .eq("tenant_id", data.tenant_id)
      .eq("id", data.id)
      .select("id")
      .single();
    if (result.error) throw new Error(appointmentError(result.error.code, result.error.message));
    return result.data;
  });
export const saveBranchHours = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(hoursSchema)
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("replace_branch_hours", {
      t: data.tenant_id,
      b: data.branch_id,
      hours: data.hours,
    });
    if (result.error) throw new Error("Não foi possível salvar o funcionamento da unidade.");
    return { ok: true };
  });
