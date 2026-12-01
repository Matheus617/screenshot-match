// @vitest-environment node
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { testDb, asUser } from "./db";
import { agendaFixture } from "./agenda-fixture";
import { animalAge } from "@/lib/animals.schemas";
let db: PGlite;
beforeAll(async () => {
  db = await testDb();
}, 30_000);
afterAll(async () => {
  await db?.close();
});
async function withAnimals(label: string, enable = true) {
  const a = await agendaFixture(db, label);
  if (enable)
    await db.query("insert into tenant_modules(tenant_id,module_key) values($1,'animals')", [a.tenant]);
  const other = await db.query<{ id: string }>(
    "insert into clients(tenant_id,name,phone) values($1,'Outro Tutor','11888888888') returning id",
    [a.tenant],
  );
  return { ...a, otherClient: other.rows[0]!.id };
}
const addAnimal = (a: Awaited<ReturnType<typeof withAnimals>>, client = a.client) =>
  asUser(db, a.user, (tx) =>
    tx.query<{ id: string }>(
      "insert into animals(tenant_id,branch_id,client_id,name,species) values($1,$2,$3,'Rex','Cão') returning id",
      [a.tenant, a.branch, client],
    ),
  );
const visit = (a: Awaited<ReturnType<typeof withAnimals>>, animal: string, client = a.client) =>
  asUser(db, a.user, (tx) =>
    tx.query(
      "insert into appointments(tenant_id,branch_id,client_id,professional_id,service_id,starts_at,ends_at,duration_minutes,animal_id) values($1,$2,$3,$4,$5,'2026-12-07 09:00','2026-12-07 09:00',1,$6) returning id",
      [a.tenant, a.branch, client, a.professional, a.service, animal],
    ),
  );
describe("animais e tutores", () => {
  it("um tutor pode ter vários animais", async () => {
    const a = await withAnimals("animals-many");
    await addAnimal(a);
    await addAnimal(a);
    const r = await db.query("select 1 from animals where client_id=$1", [a.client]);
    expect(r.rows).toHaveLength(2);
  });
  it("recusa vincular o animal a um tutor de outra empresa", async () => {
    const a = await withAnimals("animals-tenant-a");
    const b = await withAnimals("animals-tenant-b");
    await expect(addAnimal(a, b.client)).rejects.toThrow();
  });
  it("recusa o cadastro quando o módulo de animais não está contratado", async () => {
    const a = await withAnimals("animals-disabled", false);
    await expect(addAnimal(a)).rejects.toThrow();
  });
  it("agenda a visita do animal e recusa animal de outro tutor", async () => {
    const a = await withAnimals("animals-visit");
    const animal = (await addAnimal(a)).rows[0]!.id;
    await expect(visit(a, animal, a.otherClient)).rejects.toThrow(/não pertence ao tutor/);
    await visit(a, animal);
    const h = await db.query("select 1 from appointments where animal_id=$1", [animal]);
    expect(h.rows).toHaveLength(1);
  });
  it("calcula a idade pela data de nascimento ou usa a idade aproximada", () => {
    const today = new Date("2026-12-01T12:00:00");
    expect(animalAge("2024-11-15", "", today)).toBe("2 anos");
    expect(animalAge("2026-07-10", "", today)).toBe("4 meses");
    expect(animalAge(null, "cerca de 3 anos", today)).toBe("cerca de 3 anos");
  });
});
