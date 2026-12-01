import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { animalSchema } from "./animals.schemas";

export const getAnimals = createServerFn({ method: "POST" })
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
        const [read, write, agenda] = await Promise.all(
          [
            ["animals", "read"],
            ["animals", "write"],
            ["agenda", "write"],
          ].map(([m, a]) => sb.rpc("can_access", { t: data.tenant_id, m: m!, a: a!, b: b.id })),
        );
        return {
          ...b,
          read: read?.data === true,
          write: write?.data === true,
          schedule: agenda?.data === true,
        };
      }),
    );
    const visible = access.filter((b) => b.read);
    if (!visible.length) return { allowed: false, branches: [], animals: [], tutors: [] };
    const [animals, tutors] = await Promise.all([
      sb.from("animals").select("*").eq("tenant_id", data.tenant_id).order("name"),
      sb
        .from("clients")
        .select("id,name,phone,branch_id")
        .eq("tenant_id", data.tenant_id)
        .eq("archived", false)
        .order("name")
        .limit(1000),
    ]);
    if (animals.error) throw new Error("Não foi possível carregar os animais.");
    return {
      allowed: true,
      branches: visible,
      animals: animals.data ?? [],
      tutors: tutors.data ?? [],
    };
  });

export const saveAnimal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(animalSchema)
  .handler(async ({ data, context }) => {
    const { id, ...record } = data;
    const result = id
      ? await context.supabase
          .from("animals")
          .update(record)
          .eq("tenant_id", data.tenant_id)
          .eq("id", id)
          .select("id")
          .single()
      : await context.supabase.from("animals").insert(record).select("id").single();
    if (result.error)
      throw new Error("Não foi possível salvar o animal. Confira o tutor, a unidade e sua permissão.");
    return result.data;
  });

export const getAnimalHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenant_id: z.uuid(), animal_id: z.uuid() }))
  .handler(async ({ data, context }) => {
    const result = await context.supabase
      .from("appointments")
      .select("id,starts_at,service_name,professional_name,status")
      .eq("tenant_id", data.tenant_id)
      .eq("animal_id", data.animal_id)
      .order("starts_at", { ascending: false })
      .limit(200);
    if (result.error) throw new Error("Não foi possível carregar o histórico de atendimentos.");
    return result.data ?? [];
  });
