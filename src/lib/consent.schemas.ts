import { z } from "zod";
export const consentMethods = [
  { value: "presencial", label: "Presencial" },
  { value: "assinatura", label: "Assinatura em papel" },
  { value: "digital", label: "Digital" },
  { value: "verbal", label: "Verbal registrado" },
] as const;
export const termSchema = z.object({
  tenant_id: z.uuid(),
  term_key: z.uuid().optional(),
  title: z.string().trim().min(3, "Informe o título.").max(160),
  body: z.string().trim().min(11, "Escreva o texto do termo.").max(20000),
});
export const consentSchema = z.object({
  tenant_id: z.uuid(),
  client_id: z.uuid(),
  term_id: z.uuid(),
  status: z.enum(["granted", "revoked"]),
  method: z.enum(["presencial", "assinatura", "digital", "verbal"]),
  notes: z.string().trim().max(1000).default(""),
});
export type ConsentRow = { term_key: string; status: string; recorded_at: string };
/** Situação atual por termo: o registro mais recente de cada termo vale. */
export function currentConsents<T extends ConsentRow>(rows: T[]) {
  const map = new Map<string, T>();
  for (const r of [...rows].sort((a, b) => b.recorded_at.localeCompare(a.recorded_at)))
    if (!map.has(r.term_key)) map.set(r.term_key, r);
  return map;
}
