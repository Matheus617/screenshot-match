import { z } from "zod";
export const productSchema = z.object({
  id: z.uuid().optional(),
  tenant_id: z.uuid(),
  branch_id: z.uuid(),
  name: z.string().trim().min(2),
  description: z.string().trim(),
  price: z.coerce.number().min(0),
  commission_percent: z.coerce.number().min(0).max(100),
  active: z.boolean(),
});
export const commissionInput = z.object({
  tenant_id: z.uuid(),
  from: z.iso.date(),
  to: z.iso.date(),
});
export const commissionValue = (price: number | string, qty: number, percent: number | string) =>
  Math.round(Number(price) * qty * Number(percent)) / 100;
type Sale = {
  professional_id: string;
  unit_price: number | string;
  quantity: number;
  commission_percent: number | string;
};
type Visit = {
  id: string;
  professional_id: string;
  professional_name: string;
  price: number | string;
  commission_percent: number | string;
};
/** Commission per professional: completed visits' service commission plus products sold in them. */
export function summarizeCommissions(
  visits: Visit[],
  sales: (Sale & { appointment_id: string })[],
) {
  const map = new Map<
    string,
    {
      professional_id: string;
      name: string;
      visits: number;
      services: number;
      serviceCommission: number;
      products: number;
      productCommission: number;
    }
  >();
  for (const v of visits) {
    const row = map.get(v.professional_id) ?? {
      professional_id: v.professional_id,
      name: v.professional_name,
      visits: 0,
      services: 0,
      serviceCommission: 0,
      products: 0,
      productCommission: 0,
    };
    row.visits += 1;
    row.services += Number(v.price);
    row.serviceCommission += commissionValue(v.price, 1, v.commission_percent);
    map.set(v.professional_id, row);
  }
  const ids = new Set(visits.map((v) => v.id));
  for (const s of sales) {
    if (!ids.has(s.appointment_id)) continue;
    const row = map.get(s.professional_id);
    if (!row) continue;
    row.products += Number(s.unit_price) * s.quantity;
    row.productCommission += commissionValue(s.unit_price, s.quantity, s.commission_percent);
  }
  return [...map.values()]
    .map((r) => ({
      ...r,
      total: Math.round((r.serviceCommission + r.productCommission) * 100) / 100,
    }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}
