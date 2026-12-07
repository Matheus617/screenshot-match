import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { AlertTriangle, CalendarCheck, Receipt, TrendingUp, Users } from "lucide-react";
import { getOwnerReport } from "@/lib/owner-report.functions";
import { SMALL_SAMPLE, type OwnerReport } from "@/lib/owner-report";
import { money } from "@/lib/central.schemas";

const periods = [
  { days: 7, label: "7 dias" },
  { days: 30, label: "30 dias" },
  { days: 90, label: "3 meses" },
  { days: 365, label: "12 meses" },
];
function range(days: number) {
  const to = new Date();
  to.setDate(to.getDate() + 1);
  const from = new Date(to);
  from.setDate(from.getDate() - days);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}
export function OwnerReportPanel({ tenant }: { tenant: string }) {
  const [days, setDays] = useState(30);
  const r = range(days);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["owner-report", tenant, r.from, r.to],
    queryFn: () => getOwnerReport({ data: { tenant_id: tenant, ...r } }),
  });
  return (
    <section className="mb-8" aria-label="Resumo do negócio">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-semibold">Como está o negócio</h2>
          <p className="text-sm text-muted-foreground">Resumo dos últimos {periods.find((p) => p.days === days)?.label}.</p>
        </div>
        <div className="flex gap-1 rounded-md border p-1" role="group" aria-label="Período">
          {periods.map((p) => (
            <button
              key={p.days}
              type="button"
              aria-pressed={days === p.days}
              onClick={() => setDays(p.days)}
              className={`px-3 py-1.5 text-xs rounded ${days === p.days ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      {isLoading && <p className="text-sm text-muted-foreground">Carregando resumo…</p>}
      {isError && <p className="text-sm text-destructive">Não foi possível carregar o resumo agora.</p>}
      {data && data.report && <OwnerReportView report={data.report} />}
    </section>
  );
}
function Card({ icon: Icon, label, value, hint }: { icon: typeof Users; label: string; value: string; hint?: string }) {
  return (
    <article className="metric">
      <div className="flex items-center gap-2 text-muted-foreground text-xs">
        <Icon size={16} className="text-primary" />
        {label}
      </div>
      <div className="text-2xl font-semibold mt-3">{value}</div>
      {hint && <div className="text-xs text-muted-foreground mt-1">{hint}</div>}
    </article>
  );
}
function Ranking({ title, rows }: { title: string; rows: OwnerReport["services"] }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <article className="metric">
      <h3 className="font-semibold mb-4">{title}</h3>
      {rows.length ? (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.name}>
              <div className="flex justify-between gap-2 text-sm">
                <span className="truncate min-w-0">{r.name}</span>
                <span className="shrink-0 font-medium">{money(r.value)}</span>
              </div>
              <div className="h-2 rounded bg-muted mt-1">
                <div className="h-2 rounded bg-primary" style={{ width: `${(r.value / max) * 100}%` }} />
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">{r.count} atendimento{r.count === 1 ? "" : "s"}</div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Ainda sem atendimentos concluídos.</p>
      )}
    </article>
  );
}
export function OwnerReportView({ report }: { report: OwnerReport }) {
  return (
    <div className="space-y-5">
      {report.smallSample && (
        <div role="status" className="flex gap-3 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="shrink-0" size={18} />
          <p>
            <strong>Amostra pequena:</strong> apenas {report.sample} agendamento{report.sample === 1 ? "" : "s"} no período
            (o ideal são {SMALL_SAMPLE} ou mais). Os números já ajudam, mas podem mudar bastante com novos atendimentos.
          </p>
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card icon={TrendingUp} label="Faturamento" value={money(report.revenue)} hint={`${report.completed} atendimentos concluídos`} />
        <Card icon={Receipt} label="Ticket médio" value={money(report.averageTicket)} hint="Valor médio por atendimento" />
        <Card icon={Users} label="Clientes atendidos" value={String(report.clients)} hint={`${report.visits} agendamentos`} />
        <Card icon={CalendarCheck} label="Compareceram" value={`${report.attendanceRate}%`} hint={`${report.cancelRate}% cancelaram ou faltaram`} />
      </div>
      <article className="metric">
        <h3 className="font-semibold mb-4">Faturamento por dia</h3>
        {report.byDay.length ? (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.byDay}>
                <XAxis dataKey="day" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip formatter={(v) => money(Number(v))} labelFormatter={(l) => `Dia ${l}`} />
                <Bar dataKey="value" name="Faturamento" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Ainda sem atendimentos concluídos neste período.</p>
        )}
      </article>
      <div className="grid md:grid-cols-2 gap-4">
        <Ranking title="Serviços que mais faturam" rows={report.services} />
        <Ranking title="Profissionais que mais faturam" rows={report.professionals} />
      </div>
      {report.finance && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card icon={TrendingUp} label="Entrou no caixa" value={money(report.finance.income)} />
          <Card icon={Receipt} label="Saiu do caixa" value={money(report.finance.expense)} />
          <Card icon={TrendingUp} label="Sobrou" value={money(report.finance.balance)} hint={report.finance.balance < 0 ? "Gastou mais do que recebeu" : "Recebido menos pago"} />
        </div>
      )}
    </div>
  );
}
