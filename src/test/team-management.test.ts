// @vitest-environment node
import { beforeAll, afterAll, describe, expect, it } from "vitest";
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
  const owner = await createUser(db, `${label}-owner@test.dev`);
  const employee = await createUser(db, `${label}-employee@test.dev`);
  const result = await db.query<{ id: string }>(
    "insert into tenants(name,responsible_name,email) values('Empresa Ana','Ana',$1) returning id",
    [`${label}@test.dev`],
  );
  const tenant = result.rows[0]?.id;
  if (!tenant) throw new Error("Missing company");
  await db.query(
    "insert into tenant_users(tenant_id,user_id,role) values($1,$2,'owner'),($1,$3,'receptionist')",
    [tenant, owner, employee],
  );
  await db.query("insert into tenant_modules(tenant_id,module_key) values($1,'clients')", [tenant]);
  return { tenant, owner, employee };
}
describe("Team management and session auditing", () => {
  it("rejects managing an employee in another company", async () => {
    const a = await fixture("cross-a"),
      b = await fixture("cross-b");
    await expect(
      asUser(db, a.owner, (tx) =>
        tx.query("select save_team_member($1,$2,'admin',true,'[]')", [b.tenant, b.employee]),
      ),
    ).rejects.toThrow(/autorizado/);
  });
  it("preserves the owner membership", async () => {
    const a = await fixture("owner-protection");
    await expect(
      asUser(db, a.owner, (tx) =>
        tx.query("select save_team_member($1,$2,'finance',false,'[]')", [a.tenant, a.owner]),
      ),
    ).rejects.toThrow(/autorizado/);
  });
  it("rejects granting permissions for an uncontracted module and rolls back the role change", async () => {
    const a = await fixture("uncontracted");
    await expect(
      asUser(db, a.owner, (tx) =>
        tx.query("select save_team_member($1,$2,'admin',true,$3)", [
          a.tenant,
          a.employee,
          JSON.stringify([{ module_key: "clinical", action: "read", allowed: true }]),
        ]),
      ),
    ).rejects.toThrow(/inválidos/);
    const result = await db.query<{ role: string }>(
      "select role from tenant_users where tenant_id=$1 and user_id=$2",
      [a.tenant, a.employee],
    );
    expect(result.rows[0]?.role).toBe("receptionist");
  });
  it("limits a branch-specific authorization to that branch", async () => {
    const a = await fixture("branch");
    const branches = await db.query<{ id: string }>(
      "insert into branches(tenant_id,name) values($1,'Unidade A'),($1,'Unidade B') returning id",
      [a.tenant],
    );
    const first = branches.rows[0]?.id,
      second = branches.rows[1]?.id;
    if (!first || !second) throw new Error("Missing branches");
    await asUser(db, a.owner, (tx) =>
      tx.query("select save_team_member($1,$2,'professional',true,$3)", [
        a.tenant,
        a.employee,
        JSON.stringify([
          { module_key: "clients", action: "read", branch_id: first, allowed: true },
        ]),
      ]),
    );
    await db.query(
      "insert into clients(tenant_id,branch_id,name,phone) values($1,$2,'Cliente A','11111111'),($1,$3,'Cliente B','22222222')",
      [a.tenant, first, second],
    );
    const result = await asUser(db, a.employee, (tx) =>
      tx.query<{ name: string }>("select name from clients where tenant_id=$1", [a.tenant]),
    );
    expect(result.rows.map((r) => r.name)).toEqual(["Cliente A"]);
  });
  it("exposes only the manager's own team directory", async () => {
    const a = await fixture("directory-a"),
      b = await fixture("directory-b");
    const directory = await asUser(db, a.owner, (tx) =>
      tx.query<{ user_id: string }>("select * from team_directory($1)", [a.tenant]),
    );
    expect(directory.rows.map((r) => r.user_id).sort()).toEqual([a.owner, a.employee].sort());
    await expect(
      asUser(db, a.owner, (tx) => tx.query("select * from team_directory($1)", [b.tenant])),
    ).rejects.toThrow(/autorizado/);
  });
  it("records each session entry once and records its explicit exit", async () => {
    const a = await fixture("session");
    await asUser(db, a.employee, async (tx) => {
      await tx.query(
        "select set_config('request.jwt.claims', (auth.jwt() || jsonb_build_object('session_id','session-a'))::text, true)",
      );
      await tx.query("select record_session_access('LOGIN')");
      await tx.query("select record_session_access('LOGIN')");
      await tx.query("select record_session_access('LOGOUT')");
    });
    const result = await db.query<{ action: string; actor_id: string }>(
      "select action,actor_id from audit_logs where tenant_id=$1 and entity='auth' order by action",
      [a.tenant],
    );
    expect(result.rows).toEqual([
      { action: "LOGIN", actor_id: a.employee },
      { action: "LOGOUT", actor_id: a.employee },
    ]);
  });
  it("records removal of a permission with the acting manager", async () => {
    const a = await fixture("delete-audit");
    await db.query(
      "insert into user_permissions(tenant_id,user_id,module_key,action,allowed) values($1,$2,'clients','read',false)",
      [a.tenant, a.employee],
    );
    await asUser(db, a.owner, (tx) =>
      tx.query("select save_team_member($1,$2,'receptionist',true,'[]')", [a.tenant, a.employee]),
    );
    const result = await db.query<{ actor_id: string }>(
      "select actor_id from audit_logs where tenant_id=$1 and entity='user_permissions' and action='DELETE'",
      [a.tenant],
    );
    expect(result.rows[0]?.actor_id).toBe(a.owner);
  });
  it("records verified sessions with an issuance time when no session identifier is present", async () => {
    const a = await fixture("session-issuance");
    await asUser(db, a.employee, async (tx) => {
      await tx.query(
        "select set_config('request.jwt.claims', (auth.jwt() || jsonb_build_object('iat',1796155200))::text, true)",
      );
      await tx.query("select record_session_access('LOGIN')");
      await tx.query("select record_session_access('LOGIN')");
    });
    const result = await db.query<{ actor_id: string }>(
      "select actor_id from audit_logs where tenant_id=$1 and entity='auth' and action='LOGIN'",
      [a.tenant],
    );
    expect(result.rows).toEqual([{ actor_id: a.employee }]);
  });
});
