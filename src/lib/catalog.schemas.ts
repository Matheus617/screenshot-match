import { z } from "zod";

export const catalogKinds = ["branches", "professionals", "services"] as const;
export type CatalogKind = (typeof catalogKinds)[number];
export const catalogInput = z.object({ tenant_id: z.uuid(), kind: z.enum(catalogKinds) });
const base = z.object({
  id: z.uuid().optional(),
  tenant_id: z.uuid(),
  name: z.string().trim().min(2),
  active: z.boolean(),
});
export const branchSchema = base.extend({
  identifier: z.string().trim(),
  address: z.string().trim(),
  phone: z.string().trim(),
  responsible_name: z.string().trim(),
  opening_hours: z.string().trim(),
  notes: z.string().trim(),
});
export const serviceSchema = base.extend({
  branch_id: z.uuid(),
  specialty: z.string().trim(),
  duration_minutes: z.coerce.number().int().positive(),
  price: z.coerce.number().min(0),
  commission_percent: z.coerce.number().min(0).max(100),
  description: z.string().trim(),
});
export const scheduleSchema = z
  .object({
    branch_id: z.uuid(),
    weekday: z.number().int().min(0).max(6),
    starts_at: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
    ends_at: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  })
  .refine((s) => s.ends_at > s.starts_at, { message: "O término deve ser posterior ao início." });
export const professionalSchema = base.extend({
  branch_id: z.uuid(),
  phone: z.string().trim(),
  email: z.union([z.email(), z.literal("")]),
  specialty: z.string().trim(),
  default_room: z.string().trim(),
  average_minutes: z.coerce.number().int().positive(),
  notes: z.string().trim(),
  schedules: z.array(scheduleSchema),
});
export const catalogNames = {
  branches: "Unidades",
  professionals: "Profissionais",
  services: "Serviços",
};
export const weekdays = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
