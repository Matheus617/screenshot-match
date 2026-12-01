// @vitest-environment node
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { testDb, asUser } from "./db";
import { agendaFixture, insertVisit } from "./agenda-fixture";
import { summarizeCommissions } from "@/lib/products.schemas";
let db: PGlite;
beforeAll(async () => {
  db = await testDb();
}, 30_000);
afterAll(async () => {
  await db?.close();
});
async function withProduct(label: string, enable = true) {
  const a = await agendaFixture(db, label);
  if (enable)
    await db.query("insert into tenant_modules(tenant_id,module_key) values($1,'products')", [a.tenant]);
  const p = await db.query<{ id: string }>(
    "insert into products(tenant_id,branch_id,name,price,commission_percent) values($1,$2,'Shampoo',40,10) returning id",
    [a.tenant, a.branch],
  );
  const visit = await asUser(db, a.user, (tx) => insertVisit(tx, a, "09:00"));
  return { ...a, product: p.rows[0]!.id, visit: visit.rows[0]!.id };
}
const sell = (a: Awaited<ReturnType<typeof withProduct>>, qty = 2) =>
  asUser(db, a.user, (tx) =>
    tx.query<{ unit_price: string; commission_percent: string; professional_id: string }>(
      "insert into appointment_products(tenant_id,branch_id,appointment_id,product_id,professional_id,quantity,unit_price) values($1,$1,$2,$3,$1,$4,0) returning unit_price,commission_percent,professional_id",
      [a.tenant, a.visit, a.product, qty],
    ),
  );
describe("produtos vendidos na visita", () => {
  it("registra preço, comissão e profissional do momento da venda", async () => {
    const a = await withProduct("sale-snapshot");
    const r = await sell(a);
    expect(Number(r.rows[0]?.unit_price)).toBe(40);
    expect(Number(r.rows[0]?.commission_percent)).toBe(10);
    expect(r.rows[0]?.professional_id).toBe(a.professional);
  });
  it("recusa a venda quando o módulo de produtos não está contratado", async () => {
    const a = await withProduct("sale-disabled", false);
    await expect(sell(a)).rejects.toThrow();
  });
  it("guarda a comissão do serviço na visita", async () => {
    const a = await agendaFixture(db, "service-commission");
    await db.query("update services set commission_percent=30 where id=$1", [a.service]);
    const v = await asUser(db, a.user, (tx) => insertVisit(tx, a, "10:00"));
    const r = await db.query<{ commission_percent: string }>("select commission_percent from appointments where id=$1", [v.rows[0]?.id]);
    expect(Number(r.rows[0]?.commission_percent)).toBe(30);
  });
});
describe("comissão por profissional", () => {
  it("soma comissão de serviços e produtos das visitas concluídas", () => {
    const rows = summarizeCommissions(
      [{ id: "v1", professional_id: "p1", professional_name: "Ana", price: "100", commission_percent: "30" }],
      [
        { appointment_id: "v1", professional_id: "p1", unit_price: "40", quantity: 2, commission_percent: "10" },
        { appointment_id: "outra", professional_id: "p1", unit_price: "999", quantity: 1, commission_percent: "50" },
      ],
    );
    expect(rows).toEqual([expect.objectContaining({ name: "Ana", serviceCommission: 30, productCommission: 8, total: 38 })]);
  });
});
