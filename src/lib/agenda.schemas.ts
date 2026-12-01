import { z } from "zod";
import { addDays, addMonths, endOfMonth, format, startOfMonth, startOfWeek } from "date-fns";

export const appointmentStatuses = [
  "booked",
  "confirmed",
  "arrived",
  "in_progress",
  "completed",
  "cancelled",
  "no_show",
] as const;
export const statusLabels: Record<(typeof appointmentStatuses)[number], string> = {
  booked: "Agendado",
  confirmed: "Confirmado",
  arrived: "Chegou",
  in_progress: "Em atendimento",
  completed: "Concluído",
  cancelled: "Cancelado",
  no_show: "Não compareceu",
};
export const resourceSchema = z.object({
  professionals: z.array(z.object({ id: z.uuid(), name: z.string(), default_room: z.string() })),
  services: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      duration_minutes: z.number(),
      price: z.coerce.number(),
    }),
  ),
  clients: z.array(z.object({ id: z.uuid(), name: z.string(), phone: z.string() })),
  animals: z
    .array(z.object({ id: z.uuid(), name: z.string(), species: z.string(), client_id: z.uuid() }))
    .default([]),
  schedules: z.array(
    z.object({
      professional_id: z.uuid(),
      weekday: z.number(),
      starts_at: z.string(),
      ends_at: z.string(),
    }),
  ),
});
export const appointmentSchema = z.object({
  id: z.uuid().optional(),
  tenant_id: z.uuid(),
  branch_id: z.uuid(),
  client_id: z.uuid(),
  professional_id: z.uuid(),
  service_id: z.uuid(),
  animal_id: z.uuid().nullable().default(null),
  room: z.string().trim().max(100),
  starts_at: z.iso.datetime({ local: true }),
  status: z.enum(appointmentStatuses),
  notes: z.string().trim().max(5000),
});
export const agendaInput = z
  .object({
    tenant_id: z.uuid(),
    branch_id: z.uuid().optional(),
    from: z.iso.date(),
    to: z.iso.date(),
  })
  .refine(
    (v) =>
      v.to > v.from && (new Date(v.to).getTime() - new Date(v.from).getTime()) / 86400000 <= 42,
    { message: "Selecione um período de até 42 dias." },
  );
export const hoursSchema = z.object({
  tenant_id: z.uuid(),
  branch_id: z.uuid(),
  hours: z.array(
    z
      .object({
        weekday: z.number().int().min(0).max(6),
        starts_at: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
        ends_at: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
      })
      .refine((h) => h.ends_at > h.starts_at, { message: "O fim deve ser posterior ao início." }),
  ),
});
export type AgendaMode = "day" | "week" | "month";
export function agendaRange(date: Date, mode: AgendaMode) {
  const start =
    mode === "week"
      ? startOfWeek(date, { weekStartsOn: 1 })
      : mode === "month"
        ? startOfMonth(date)
        : date;
  const finish =
    mode === "week"
      ? addDays(start, 7)
      : mode === "month"
        ? addDays(endOfMonth(start), 1)
        : addDays(start, 1);
  return { from: format(start, "yyyy-MM-dd"), to: format(finish, "yyyy-MM-dd") };
}
export function shiftAgenda(date: Date, mode: AgendaMode, direction: number) {
  return mode === "month"
    ? addMonths(date, direction)
    : addDays(date, direction * (mode === "week" ? 7 : 1));
}
export function endTime(starts_at: string, minutes: number) {
  const d = new Date(starts_at);
  return Number.isNaN(d.getTime()) ? "—" : format(new Date(d.getTime() + minutes * 60000), "HH:mm");
}
export const recurrenceFrequencies = ["weekly", "biweekly", "monthly"] as const;
export type RecurrenceFrequency = (typeof recurrenceFrequencies)[number];
export const recurrenceLabels: Record<RecurrenceFrequency | "single", string> = {
  single: "Sessão única",
  weekly: "Semanal",
  biweekly: "Quinzenal",
  monthly: "Mensal",
};
/** Session start times (local "YYYY-MM-DDTHH:mm:00"). Monthly keeps the day, clamped to month end. */
export function recurrenceDates(first: string, frequency: RecurrenceFrequency, sessions: number) {
  const [d = "", t = "00:00:00"] = first.split("T");
  const [y = 2000, m = 1, day = 1] = d.split("-").map(Number);
  return Array.from({ length: sessions }, (_, i) => {
    let date: Date;
    if (frequency === "monthly") {
      const last = new Date(Date.UTC(y, m - 1 + i + 1, 0)).getUTCDate();
      date = new Date(Date.UTC(y, m - 1 + i, Math.min(day, last)));
    } else date = new Date(Date.UTC(y, m - 1, day + i * (frequency === "weekly" ? 7 : 14)));
    return `${date.toISOString().slice(0, 10)}T${t}`;
  });
}
export const recurrenceSchema = z.object({
  tenant_id: z.uuid(),
  branch_id: z.uuid(),
  client_id: z.uuid(),
  professional_id: z.uuid(),
  service_id: z.uuid(),
  animal_id: z.uuid().nullable().optional(),
  room: z.string().trim().max(100),
  notes: z.string().trim().max(5000),
  frequency: z.enum(recurrenceFrequencies),
  starts: z
    .array(z.iso.datetime({ local: true }))
    .min(2)
    .max(52),
  dry_run: z.boolean(),
});
