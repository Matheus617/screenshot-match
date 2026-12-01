// @vitest-environment node
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { testDb, asUser } from "./db";
let db: PGlite;
beforeAll(async () => {
  db = await testDb();
}, 30_000);
afterAll(async () => {
  await db?.close();
});
describe("Usuários só conseguem acessar os módulos autorizados", () => {
  it("Uma pessoa sem acesso não consegue chamar a verificação privada de permissões", async () => {
    await expect(
      asUser(db, null, (tx) =>
        tx.query("select can_access('00000000-0000-0000-0000-000000000000','clients','read')"),
      ),
    ).rejects.toThrow(/permission denied/);
  });
});
