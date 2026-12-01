// @vitest-environment node
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { testDb, asUser, createUser } from "./db";
let db: PGlite;
beforeAll(async () => {
  db = await testDb();
}, 30_000);
afterAll(async () => {
  await db?.close();
});
async function fixture(label: string) {
  const owner = await createUser(db, `${label}@test.dev`);
  const rows = await db.query<{ id: string }>(
    "insert into tenants(name,responsible_name,email) values('Empresa Ana','Ana',$1) returning id",
    [`${label}@test.dev`],
  );
  const tenant = rows.rows[0]?.id;
  if (!tenant) throw new Error("Missing tenant");
  await db.query("insert into tenant_users(tenant_id,user_id,role) values($1,$2,'owner')", [
    tenant,
    owner,
  ]);
  await db.query(
    "insert into tenant_modules(tenant_id,module_key) select $1,key from modules where key in ('branches','professionals','services')",
    [tenant],
  );
  const branches = await db.query<{ id: string }>(
    "insert into branches(tenant_id,name) values($1,'Centro'),($1,'Norte') returning id",
    [tenant],
  );
  const first = branches.rows[0]?.id,
    second = branches.rows[1]?.id;
  if (!first || !second) throw new Error("Missing branches");
  return { owner, tenant, first, second };
}
const record = (branch_id: string) => ({
  branch_id,
  name: "Ana profissional",
  phone: "11999999999",
  email: "",
  specialty: "Estética",
  default_room: "Sala 1",
  average_minutes: 45,
  active: true,
  notes: "",
});
describe("Cadastros operacionais", () => {
  it("saves one professional with schedules at two units and reads both back", async () => {
    const a = await fixture("catalog-multiple");
    const result = await asUser(db, a.owner, (tx) =>
      tx.query<{ id: string }>("select create_professional($1,$2,$3) as id", [
        a.tenant,
        JSON.stringify(record(a.first)),
        JSON.stringify([
          { branch_id: a.first, weekday: 1, starts_at: "09:00", ends_at: "12:00" },
          { branch_id: a.second, weekday: 2, starts_at: "13:00", ends_at: "18:00" },
        ]),
      ]),
    );
    const p = result.rows[0]?.id;
    const hours = await asUser(db, a.owner, (tx) =>
      tx.query<{ branch_id: string }>(
        "select branch_id from professional_schedules where professional_id=$1 order by weekday",
        [p],
      ),
    );
    expect(hours.rows.map((h) => h.branch_id)).toEqual([a.first, a.second]);
  });
  it("rolls back professional changes when a schedule is invalid", async () => {
    const a = await fixture("catalog-rollback");
    await expect(
      asUser(db, a.owner, (tx) =>
        tx.query("select create_professional($1,$2,$3)", [
          a.tenant,
          JSON.stringify(record(a.first)),
          JSON.stringify([
            { branch_id: a.first, weekday: 1, starts_at: "18:00", ends_at: "09:00" },
          ]),
        ]),
      ),
    ).rejects.toThrow(/check constraint/);
    expect(
      (await db.query("select id from professionals where tenant_id=$1", [a.tenant])).rows,
    ).toEqual([]);
  });
  it("stores service duration and price without rounding the duration", async () => {
    const a = await fixture("catalog-service");
    await asUser(db, a.owner, (tx) =>
      tx.query(
        "insert into services(tenant_id,branch_id,name,duration_minutes,price) values($1,$2,'Consulta',45,125.50)",
        [a.tenant, a.first],
      ),
    );
    const result = await asUser(db, a.owner, (tx) =>
      tx.query<{ duration_minutes: number; price: string }>(
        "select duration_minutes,price from services where tenant_id=$1",
        [a.tenant],
      ),
    );
    expect(result.rows[0]?.duration_minutes).toBe(45);
    expect(Number(result.rows[0]?.price)).toBe(125.5);
  });
  it("rejects a professional schedule that points at another company", async () => {
    const a = await fixture("catalog-link-a"),
      b = await fixture("catalog-link-b");
    await expect(
      asUser(db, a.owner, (tx) =>
        tx.query("select create_professional($1,$2,$3)", [
          a.tenant,
          JSON.stringify(record(a.first)),
          JSON.stringify([
            { branch_id: b.first, weekday: 1, starts_at: "09:00", ends_at: "12:00" },
          ]),
        ]),
      ),
    ).rejects.toThrow(/autorizada/);
  });
});
