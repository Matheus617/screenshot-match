import { useState } from "react";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { Building2, Download, Percent } from "lucide-react";
import { WorkspaceShell, workspaceOptions } from "./workspace";
import { Empty } from "./platform";
import { getCommissions } from "@/lib/products.functions";
import { money } from "@/lib/central.schemas";
import { toCsv, downloadCsv } from "@/lib/csv";
import { Button } from "@/components/ui/button";

export const commissionsOptions = (tenant_id: string, from: string, to: string) =>
  queryOptions({
    queryKey: ["commissions", tenant_id, from, to],
    queryFn: () => getCommissions({ data: { tenant_id, from, to } }),
  });
export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const next = new Date(Date.UTC(y ?? 2000, m ?? 1, 1));
  return { from: `${month}-01`, to: next.toISOString().slice(0, 10) };
}
export function CommissionsPage() {
  const { data: w } = useSuspenseQuery(workspaceOptions);
  const memberships = w.memberships.filter((m) => m.active && m.tenants?.status === "active");
  const tenant = memberships[0]?.tenant_id;
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  return (
    <WorkspaceShell workspace={w} section="Comissões">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Operação da empresa</div>
          <h1>Comissões por profissional</h1>
          <p>Visitas concluídas no mês, com a comissão do serviço e dos produtos vendidos.</p>
        </div>
        <label className="form-label max-w-xs">
          Mês
          <input
            type="month"
            aria-label="Mês"
            className="form-select"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
          />
        </label>
      </div>
      {tenant ? (
        <CommissionTable tenant={tenant} month={month} />
      ) : (
        <Empty
          icon={Building2}
          title="Nenhuma empresa vinculada"
          text="As comissões pertencem ao ambiente de cada empresa."
        />
      )}
    </WorkspaceShell>
  );
}
function CommissionTable({ tenant, month }: { tenant: string; month: string }) {
  const range = monthRange(month);
  const { data } = useSuspenseQuery(commissionsOptions(tenant, range.from, range.to));
  if (!data.allowed)
    return (
      <Empty
        icon={Percent}
        title="Relatório indisponível"
        text="Seu acesso aos relatórios não foi autorizado. Consulte o responsável pela empresa."
      />
    );
  if (!data.rows.length)
    return (
      <Empty
        icon={Percent}
        title="Nenhuma visita concluída"
        text="As comissões aparecem quando visitas deste mês são marcadas como concluídas."
      />
    );
  const total = data.rows.reduce((s, r) => s + r.total, 0);
  return (
    <>
      <div className="flex justify-between items-center gap-3 mb-5">
        <span className="text-sm text-muted-foreground">
          Total do mês: <strong className="text-foreground">{money(total)}</strong>
        </span>
        <Button
          variant="outline"
          onClick={() =>
            downloadCsv(
              `comissoes-${month}`,
              toCsv(
                [
                  "Profissional",
                  "Visitas concluídas",
                  "Serviços",
                  "Comissão de serviços",
                  "Produtos",
                  "Comissão de produtos",
                  "Total",
                ],
                data.rows.map((r) => [
                  r.name,
                  r.visits,
                  money(r.services),
                  money(r.serviceCommission),
                  money(r.products),
                  money(r.productCommission),
                  money(r.total),
                ]),
              ),
            )
          }
        >
          <Download />
          Exportar CSV
        </Button>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Profissional</th>
              <th>Visitas</th>
              <th>Serviços / comissão</th>
              <th>Produtos / comissão</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.professional_id}>
                <td className="font-medium">{r.name}</td>
                <td>{r.visits}</td>
                <td>
                  {money(r.services)} · <strong>{money(r.serviceCommission)}</strong>
                </td>
                <td>
                  {money(r.products)} · <strong>{money(r.productCommission)}</strong>
                </td>
                <td className="font-semibold">{money(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
