import { z } from "zod";
export const tenantSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2),
  responsible_name: z.string().trim().min(2),
  email: z.email(),
  phone: z.string().default(""),
  document: z.string().default(""),
  segment: z.string().default("beleza"),
  status: z.enum(["active", "suspended", "inactive"]).default("active"),
  setup_amount: z.coerce.number().min(0),
  monthly_amount: z.coerce.number().min(0),
  due_day: z.coerce.number().int().min(1).max(31),
  notes: z.string().default(""),
  modules: z.array(z.string()),
});
export const inviteSchema = z.object({
  tenant_id: z.string().uuid(),
  email: z.email(),
  role: z.enum(["owner", "admin", "receptionist", "professional", "finance"]),
  origin: z.url(),
});
export const clientSchema = z.object({
  id: z.string().uuid().optional(),
  tenant_id: z.string().uuid(),
  name: z.string().trim().min(2),
  phone: z.string().trim().min(8),
  email: z.union([z.email(), z.literal("")]),
  notes: z.string().default(""),
});
export const money = (value: number | string) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value));
export const statusNames: Record<string, string> = {
  active: "Ativa",
  suspended: "Suspensa",
  inactive: "Inativa",
};
export const roles: Record<string, string> = {
  owner: "Proprietário",
  admin: "Administrador",
  receptionist: "Recepcionista",
  professional: "Profissional",
  finance: "Financeiro",
};
export function pageHead(title: string, description: string, privatePage = true) {
  return {
    meta: [
      { title: `${title} | Sistema Central` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} | Sistema Central` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      ...(privatePage ? [{ name: "robots", content: "noindex, nofollow" }] : []),
    ],
  };
}
