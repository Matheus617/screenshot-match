import { z } from "zod";

export const financePeriods = ["today", "7d", "30d", "month", "all"] as const;
export type FinancePeriod = (typeof financePeriods)[number];
export const periodLabels: Record<FinancePeriod, string> = {
  today: "Hoje",
  "7d": "Últimos 7 dias",
  "30d": "Últimos 30 dias",
  month: "Este mês",
  all: "Tudo",
};
export const accountKinds = { client: "Cliente", supplier: "Fornecedor", other: "Outro" } as const;
export const paymentMethods = ["Dinheiro", "Pix", "Cartão de crédito", "Cartão de débito", "Boleto", "Transferência", "Outro"];

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Inclusive date range (YYYY-MM-DD) for a period, or null for "all". */
export function periodRange(period: FinancePeriod, today = new Date()): { from: string; to: string } | null {
  if (period === "all") return null;
  const to = iso(today);
  const start = new Date(today);
  if (period === "7d") start.setDate(start.getDate() - 6);
  if (period === "30d") start.setDate(start.getDate() - 29);
  if (period === "month") start.setDate(1);
  return { from: iso(start), to };
}

type EntryLike = { kind: string; status: string; amount: number | string; due_date: string; paid_at: string | null };
const inRange = (d: string | null, r: { from: string; to: string } | null) =>
  !!d && (!r || (d >= r.from && d <= r.to));

/** Open amounts count by due date; settled amounts count by payment date. */
export function summarizeFinance(entries: EntryLike[], range: { from: string; to: string } | null) {
  const s = { receivable: 0, received: 0, payable: 0, paid: 0, balance: 0 };
  for (const e of entries) {
    const cents = Math.round(Number(e.amount) * 100);
    if (e.status === "open" && inRange(e.due_date, range)) {
      if (e.kind === "in") s.receivable += cents;
      else s.payable += cents;
    }
    if (e.status === "closed" && inRange(e.paid_at, range)) {
      if (e.kind === "in") s.received += cents;
      else s.paid += cents;
    }
  }
  s.balance = s.received - s.paid;
  return Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v / 100])) as typeof s;
}

const text = (max: number) => z.string().trim().max(max).default("");
export const accountSchema = z.object({
  id: z.uuid().optional(),
  tenant_id: z.uuid(),
  name: z.string().trim().min(2, "Informe o nome").max(160),
  kind: z.enum(["client", "supplier", "other"]),
  contact: text(160),
  document: text(20),
  notes: text(1000),
});
export const entrySchema = z
  .object({
    id: z.uuid().optional(),
    tenant_id: z.uuid(),
    branch_id: z.uuid("Escolha a unidade"),
    account_id: z.uuid().nullable(),
    kind: z.enum(["in", "out"]),
    description: z.string().trim().min(2, "Informe a descrição").max(200),
    category: text(80),
    amount: z.coerce.number().positive("Informe um valor maior que zero").max(9_999_999_999),
    due_date: z.iso.date("Informe o vencimento"),
    status: z.enum(["open", "closed"]),
    paid_at: z.iso.date().nullable(),
    payment_method: text(60),
  })
  .transform((e) => ({ ...e, amount: Math.round(e.amount * 100) / 100 }));
