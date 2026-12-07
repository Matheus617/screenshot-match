/** Below this many visits, results are shown but flagged as a small sample. */
export const SMALL_SAMPLE = 30;
export type ReportVisit = {
  starts_at: string;
  status: string;
  price: number | string;
  service_name: string;
  professional_name: string;
  client_id: string;
};
export type ReportFinance = { kind: string; status: string; amount: number | string };
const cents = (v: number | string) => Math.round(Number(v) * 100);
function top(map: Map<string, { count: number; value: number }>, n = 5) {
  return [...map.entries()]
    .map(([name, v]) => ({ name, count: v.count, value: v.value / 100 }))
    .sort((a, b) => b.value - a.value || b.count - a.count)
    .slice(0, n);
}
export function summarizeOwnerReport(visits: ReportVisit[], finance: ReportFinance[] | null) {
  const done = visits.filter((v) => v.status === "completed");
  const cancelled = visits.filter((v) => v.status === "cancelled" || v.status === "no_show");
  const revenue = done.reduce((s, v) => s + cents(v.price), 0);
  const days = new Map<string, { count: number; value: number }>();
  const services = new Map<string, { count: number; value: number }>();
  const pros = new Map<string, { count: number; value: number }>();
  for (const v of done) {
    for (const [map, key] of [
      [days, v.starts_at.slice(0, 10)],
      [services, v.service_name || "Sem serviço"],
      [pros, v.professional_name || "Sem profissional"],
    ] as const) {
      const row = map.get(key) ?? { count: 0, value: 0 };
      row.count += 1;
      row.value += cents(v.price);
      map.set(key, row);
    }
  }
  const sum = (kind: string) =>
    (finance ?? [])
      .filter((f) => f.kind === kind && f.status === "closed")
      .reduce((s, f) => s + cents(f.amount), 0);
  return {
    sample: visits.length,
    smallSample: visits.length < SMALL_SAMPLE,
    visits: visits.length,
    completed: done.length,
    clients: new Set(visits.map((v) => v.client_id)).size,
    revenue: revenue / 100,
    averageTicket: done.length ? Math.round(revenue / done.length) / 100 : 0,
    attendanceRate: visits.length ? Math.round((done.length / visits.length) * 100) : 0,
    cancelRate: visits.length ? Math.round((cancelled.length / visits.length) * 100) : 0,
    byDay: [...days.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, v]) => ({ day: `${day.slice(8, 10)}/${day.slice(5, 7)}`, value: v.value / 100 })),
    services: top(services),
    professionals: top(pros),
    finance: finance
      ? { income: sum("in") / 100, expense: sum("out") / 100, balance: (sum("in") - sum("out")) / 100 }
      : null,
  };
}
export type OwnerReport = ReturnType<typeof summarizeOwnerReport>;
