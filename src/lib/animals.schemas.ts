import { z } from "zod";
export const animalSexes = ["female", "male", "unknown"] as const;
export const sexLabels: Record<(typeof animalSexes)[number], string> = {
  female: "Fêmea",
  male: "Macho",
  unknown: "Não informado",
};
export const animalSchema = z
  .object({
    id: z.uuid().optional(),
    tenant_id: z.uuid(),
    branch_id: z.uuid(),
    client_id: z.uuid(),
    name: z.string().trim().min(1).max(120),
    species: z.string().trim().min(1).max(80),
    breed: z.string().trim().max(80),
    sex: z.enum(animalSexes),
    birth_date: z.iso.date().nullable(),
    approximate_age: z.string().trim().max(60),
    notes: z.string().trim().max(5000),
    active: z.boolean(),
  })
  .refine((a) => !a.birth_date || a.birth_date <= new Date().toISOString().slice(0, 10), {
    message: "A data de nascimento não pode estar no futuro.",
    path: ["birth_date"],
  });
/** Idade exibida: calculada pela data de nascimento ou a idade aproximada informada. */
export function animalAge(birth: string | null, approximate: string, today = new Date()) {
  if (!birth) return approximate || "—";
  const b = new Date(`${birth}T12:00:00`);
  let months = (today.getFullYear() - b.getFullYear()) * 12 + today.getMonth() - b.getMonth();
  if (today.getDate() < b.getDate()) months -= 1;
  if (months < 1) return "Menos de 1 mês";
  if (months < 12) return `${months} ${months === 1 ? "mês" : "meses"}`;
  const years = Math.floor(months / 12);
  return `${years} ${years === 1 ? "ano" : "anos"}`;
}
