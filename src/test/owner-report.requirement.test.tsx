import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, it, expect, vi } from "vitest";
vi.mock("@/lib/owner-report.functions", () => ({ getOwnerReport: vi.fn() }));
vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: unknown }) => children,
  BarChart: () => null, Bar: () => null, XAxis: () => null, Tooltip: () => null,
}));
import { OwnerReportView } from "@/components/central/owner-report";
import { summarizeOwnerReport, type ReportVisit } from "@/lib/owner-report";
const visits = (n: number): ReportVisit[] =>
  Array.from({ length: n }, (_, i) => ({
    starts_at: "2026-11-10T10:00:00", status: "completed", price: 100,
    service_name: "Banho", professional_name: "Ana", client_id: `c${i}`,
  }));
afterEach(cleanup);
describe("Relatórios com poucos dados avisam que a amostra é pequena", () => {
  it("O dono vê os números e o aviso de amostra pequena com 5 agendamentos", () => {
    render(<OwnerReportView report={summarizeOwnerReport(visits(5), null)} />);
    expect(screen.getByRole("status")).toHaveTextContent("Amostra pequena");
    expect(screen.getAllByText(/500,00/).length).toBeGreaterThan(0);
  });
  it("O dono não vê o aviso com 30 agendamentos", () => {
    render(<OwnerReportView report={summarizeOwnerReport(visits(30), null)} />);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
