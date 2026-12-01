// @vitest-environment node
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { testDb, asUser } from "./db";
import { agendaFixture } from "./agenda-fixture";
import { summarizeFinance, periodRange } from "@/lib/finance.schemas";
let db: PGlite;
beforeAll(async () => { db = await testDb(); }, 30_000);
afterAll(async () => { await db?.close(); });
async function setup(label: string, enable = true) {
  const a = await agendaFixture(db, label);
  if (enable) await db.query("insert into tenant_modules(tenant_id,module_key) values($1,'finance')", [a.tenant]);
  return a;
}
const insertEntry = (a: { tenant: string; branch: string; user: string }, extra = "") =>
  asUser(db, a.user, (tx) =>
    tx.query<{ id: string; paid_at: string | null }>(
      `insert into financial_entries(tenant_id,branch_id,kind,description,amount,due_date${extra ? ",status" : ""}) values($1,$2,'in','Mensalidade',100,'2026-01-10'${extra ? ",'closed'" : ""}) returning id,paid_at::text`,
      [a.tenant, a.branch],
    ),
  );
describe("financeiro", () => {
  it("registra lançamentos e preenche a data de pagamento ao fechar", async () => {
    const a = await setup("fin-ok");
    const r = await insertEntry(a, "closed");
    expect(r.rows[0]?.paid_at).toBeTruthy();
  });
  it("recusa lançamentos sem o módulo contratado", async () => {
    const a = await setup("fin-off", false);
    await expect(insertEntry(a)).rejects.toThrow();
  });
  it("não mostra lançamentos de outra empresa", async () => {
    const a = await setup("fin-a");
    const b = await setup("fin-b");
    await insertEntry(a);
    const r = await asUser(db, b.user, (tx) => tx.query("select id from financial_entries where tenant_id=$1", [a.tenant]));
    expect(r.rows).toHaveLength(0);
  });
  it("guarda o histórico, inclusive de exclusões", async () => {
    const a = await setup("fin-hist");
    const id = (await insertEntry(a)).rows[0]!.id;
    await asUser(db, a.user, (tx) => tx.query("delete from financial_entries where id=$1", [id]));
    const h = await asUser(db, a.user, (tx) => tx.query<{ action: string }>("select action from finance_history($1,$2)", [a.tenant, id]));
    expect(h.rows.map((r) => r.action).sort()).toEqual(["DELETE", "INSERT"]);
  });
  it("calcula indicadores do período", () => {
    const s = summarizeFinance(
      [
        { kind: "in", status: "open", amount: 100, due_date: "2026-03-05", paid_at: null },
        { kind: "in", status: "closed", amount: "250.10", due_date: "2026-02-01", paid_at: "2026-03-02" },
        { kind: "out", status: "closed", amount: 80, due_date: "2026-03-01", paid_at: "2026-03-03" },
        { kind: "out", status: "open", amount: 40, due_date: "2026-04-01", paid_at: null },
      ],
      periodRange("month", new Date(2026, 2, 20)),
    );
    expect(s).toEqual({ receivable: 100, received: 250.1, payable: 0, paid: 80, balance: 170.1 });
  });
});
