// @vitest-environment node
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { testDb, asUser } from "./db";
import { agendaFixture, insertVisit, type AgendaFixture } from "./agenda-fixture";
let db: PGlite;
beforeAll(async () => {
  db = await testDb();
}, 30_000);
afterAll(async () => {
  await db?.close();
});
type Result = {
  series_id: string | null;
  results: { starts_at: string; ok: boolean; reason?: string }[];
};
const plan = (a: AgendaFixture, starts: string[], dry: boolean) =>
  asUser(db, a.user, (tx) =>
    tx.query<{ r: Result }>("select schedule_recurrence($1,$2,'weekly',$3::timestamp[],$4) as r", [
      a.tenant,
      JSON.stringify({
        branch_id: a.branch,
        client_id: a.client,
        professional_id: a.professional,
        service_id: a.service,
      }),
      starts,
      dry,
    ]),
  );
async function fixture(label: string) {
  const a = await agendaFixture(db, label);
  await db.query("insert into tenant_modules(tenant_id,module_key) values($1,'recurrence')", [
    a.tenant,
  ]);
  return a;
}
const mondays = ["2026-12-07 09:00", "2026-12-14 09:00", "2026-12-21 09:00"];
describe("agendamentos recorrentes", () => {
  it("a verificação aponta o conflito sem salvar nenhuma sessão", async () => {
    const a = await fixture("rec-dry");
    await asUser(db, a.user, (tx) => insertVisit(tx, a, "09:00"));
    const r = (await plan(a, mondays, true)).rows[0]!.r;
    expect(r.results.map((x) => x.ok)).toEqual([false, true, true]);
    expect(r.results[0]?.reason).toBe("conflict");
    expect(
      (await db.query("select 1 from appointments where tenant_id=$1", [a.tenant])).rows,
    ).toHaveLength(1);
  });
  it("a confirmação cria todas as sessões da série", async () => {
    const a = await fixture("rec-save");
    const r = (await plan(a, mondays, false)).rows[0]!.r;
    const rows = await db.query<{ series_index: number }>(
      "select series_index from appointments where series_id=$1 order by series_index",
      [r.series_id],
    );
    expect(rows.rows.map((x) => x.series_index)).toEqual([1, 2, 3]);
  });
  it("a confirmação com conflito não cria nenhuma sessão", async () => {
    const a = await fixture("rec-atomic");
    await asUser(db, a.user, (tx) => insertVisit(tx, a, "09:00"));
    await expect(plan(a, mondays, false)).rejects.toThrow();
    expect(
      (await db.query("select 1 from appointments where tenant_id=$1", [a.tenant])).rows,
    ).toHaveLength(1);
  });
  it("sem o módulo de recorrência contratado, a série é recusada", async () => {
    const a = await agendaFixture(db, "rec-off");
    await expect(plan(a, mondays, true)).rejects.toThrow(/não autorizada/);
  });
});
import { recurrenceDates } from "@/lib/agenda.schemas";
describe("datas da recorrência", () => {
  it("quinzenal soma 14 dias e mensal mantém o dia limitado ao fim do mês", () => {
    expect(recurrenceDates("2026-12-07T09:00:00", "biweekly", 2)).toEqual([
      "2026-12-07T09:00:00",
      "2026-12-21T09:00:00",
    ]);
    expect(recurrenceDates("2027-01-31T10:00:00", "monthly", 3)).toEqual([
      "2027-01-31T10:00:00",
      "2027-02-28T10:00:00",
      "2027-03-31T10:00:00",
    ]);
  });
});
