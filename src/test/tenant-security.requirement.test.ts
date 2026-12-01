// @vitest-environment node
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { testDb, createUser, asUser } from "./db";
import { agendaFixture, insertVisit } from "./agenda-fixture";
let db: PGlite;
beforeAll(async () => {
  db = await testDb();
}, 30_000);
afterAll(async () => {
  await db?.close();
});
async function company(email: string) {
  const user = await createUser(db, email);
  const result = await db.query<{ id: string }>(
    "insert into tenants(name,responsible_name,email) values('Empresa de teste','Responsável',$1) returning id",
    [email],
  );
  const tenant = result.rows[0]?.id;
  if (!tenant) throw new Error("No tenant");
  await db.query("insert into tenant_users(tenant_id,user_id,role) values($1,$2,'owner')", [
    tenant,
    user,
  ]);
  await db.query("insert into tenant_modules(tenant_id,module_key) values($1,'clients')", [tenant]);
  return { user, tenant };
}
describe("Uma empresa não consegue acessar dados de outra", () => {
  it("A proprietária não consegue consultar uma visita da agenda de outra empresa", async () => {
    const a = await agendaFixture(db, "agenda-isolation-ana"),
      b = await agendaFixture(db, "agenda-isolation-bruna");
    const visit = await asUser(db, b.user, (tx) => insertVisit(tx, b, "09:00"));
    const result = await asUser(db, a.user, (tx) =>
      tx.query("select id from appointments where id=$1", [visit.rows[0]?.id]),
    );
    expect(result.rows).toEqual([]);
  });
  it("A proprietária não consegue ler unidades, profissionais e serviços de outra empresa", async () => {
    const a = await company("catalog-ana@test.dev");
    const b = await company("catalog-bruna@test.dev");
    await db.query(
      "insert into tenant_modules(tenant_id,module_key) select $1,key from modules where key in ('branches','professionals','services')",
      [a.tenant],
    );
    const branches = await db.query<{ id: string }>(
      "insert into branches(tenant_id,name) values($1,'Unidade Bruna') returning id",
      [b.tenant],
    );
    const branch = branches.rows[0]?.id;
    if (!branch) throw new Error("Missing branch");
    await db.query(
      "insert into professionals(tenant_id,branch_id,name) values($1,$2,'Profissional Bruna')",
      [b.tenant, branch],
    );
    await db.query(
      "insert into services(tenant_id,branch_id,name,duration_minutes) values($1,$2,'Serviço Bruna',45)",
      [b.tenant, branch],
    );
    for (const table of ["branches", "professionals", "services"]) {
      const result = await asUser(db, a.user, (tx) =>
        tx.query(`select * from ${table} where tenant_id=$1`, [b.tenant]),
      );
      expect(result.rows).toEqual([]);
    }
  });
  it("O proprietário não consegue consultar diretamente um cliente de outra empresa", async () => {
    const a = await company("ana-isolation@test.dev");
    const b = await company("bruno-isolation@test.dev");
    const result = await db.query<{ id: string }>(
      "insert into clients(tenant_id,name,phone) values($1,'Cliente Bruno','11999999999') returning id",
      [b.tenant],
    );
    const read = await asUser(db, a.user, (tx) =>
      tx.query("select * from clients where id=$1", [result.rows[0]?.id]),
    );
    expect(read.rows).toEqual([]);
  });
  it("O proprietário não consegue criar um cliente em outra empresa", async () => {
    const a = await company("ana-write@test.dev");
    const b = await company("bruno-write@test.dev");
    await expect(
      asUser(db, a.user, (tx) =>
        tx.query("insert into clients(tenant_id,name,phone) values($1,'Cliente','11999999999')", [
          b.tenant,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
  });
  it("O proprietário consegue cadastrar e consultar os clientes da sua própria empresa", async () => {
    const a = await company("ana-own@test.dev");
    await asUser(db, a.user, (tx) =>
      tx.query(
        "insert into clients(tenant_id,name,phone) values($1,'Cliente próprio','11999999998')",
        [a.tenant],
      ),
    );
    const result = await asUser(db, a.user, (tx) =>
      tx.query<{ name: string }>("select name from clients where tenant_id=$1", [a.tenant]),
    );
    expect(result.rows[0]?.name).toBe("Cliente próprio");
  });
});
describe("Módulos não contratados são bloqueados também no servidor", () => {
  it("A proprietária não consegue consultar nem criar visitas quando a agenda não está contratada", async () => {
    const a = await agendaFixture(db, "agenda-module-disabled");
    await asUser(db, a.user, (tx) => insertVisit(tx, a, "09:00"));
    await db.query(
      "update tenant_modules set enabled=false where tenant_id=$1 and module_key='agenda'",
      [a.tenant],
    );
    expect(
      (
        await asUser(db, a.user, (tx) =>
          tx.query("select id from appointments where tenant_id=$1", [a.tenant]),
        )
      ).rows,
    ).toEqual([]);
    await expect(asUser(db, a.user, (tx) => insertVisit(tx, a, "10:00"))).rejects.toThrow(
      /row-level security/,
    );
  });
  it("O proprietário não consegue ler clientes quando o módulo não está contratado", async () => {
    const a = await company("disabled@test.dev");
    await db.query("update tenant_modules set enabled=false where tenant_id=$1", [a.tenant]);
    const result = await asUser(db, a.user, (tx) =>
      tx.query<{ allowed: boolean }>("select can_access($1,'clients','read') as allowed", [
        a.tenant,
      ]),
    );
    expect(result.rows[0]?.allowed).toBe(false);
  });
  it("O proprietário não consegue ativar seus próprios módulos", async () => {
    const a = await company("activation@test.dev");
    const result = await asUser(db, a.user, (tx) =>
      tx.query("update tenant_modules set enabled=false where tenant_id=$1 returning *", [
        a.tenant,
      ]),
    );
    expect(result.rows).toEqual([]);
  });
  it("O proprietário de uma empresa suspensa não consegue acessar clientes", async () => {
    const a = await company("suspended@test.dev");
    await db.query("update tenants set status='suspended' where id=$1", [a.tenant]);
    const result = await asUser(db, a.user, (tx) =>
      tx.query<{ allowed: boolean }>("select can_access($1,'clients','read') as allowed", [
        a.tenant,
      ]),
    );
    expect(result.rows[0]?.allowed).toBe(false);
  });
});
describe("Usuários só conseguem acessar os módulos autorizados", () => {
  it("Uma profissional autorizada em outra unidade não consegue ler as visitas do Centro", async () => {
    const a = await agendaFixture(db, "agenda-branch-permission");
    await asUser(db, a.user, (tx) => insertVisit(tx, a, "09:00"));
    const employee = await createUser(db, "agenda-branch-bruna@test.dev");
    await db.query(
      "insert into tenant_users(tenant_id,user_id,role) values($1,$2,'professional')",
      [a.tenant, employee],
    );
    const branches = await db.query<{ id: string }>(
      "insert into branches(tenant_id,name) values($1,'Norte') returning id",
      [a.tenant],
    );
    const branch = branches.rows[0]?.id;
    if (!branch) throw new Error("Missing branch");
    await db.query(
      "insert into user_permissions(tenant_id,user_id,module_key,action,branch_id,allowed) values($1,$2,'agenda','read',$3,true)",
      [a.tenant, employee, branch],
    );
    expect(
      (
        await asUser(db, employee, (tx) =>
          tx.query("select id from appointments where tenant_id=$1", [a.tenant]),
        )
      ).rows,
    ).toEqual([]);
  });
  it("O proprietário consegue bloquear a leitura de clientes da recepcionista", async () => {
    const a = await company("permissions-owner@test.dev");
    const user = await createUser(db, "permissions-receptionist@test.dev");
    await db.query(
      "insert into tenant_users(tenant_id,user_id,role) values($1,$2,'receptionist')",
      [a.tenant, user],
    );
    await asUser(db, a.user, (tx) =>
      tx.query("select save_team_member($1,$2,'receptionist',true,$3::jsonb)", [
        a.tenant,
        user,
        JSON.stringify([
          { module_key: "clients", action: "read", branch_id: null, allowed: false },
        ]),
      ]),
    );
    const result = await asUser(db, user, (tx) =>
      tx.query<{ allowed: boolean }>("select can_access($1,'clients','read') as allowed", [
        a.tenant,
      ]),
    );
    expect(result.rows[0]?.allowed).toBe(false);
  });
  it("O proprietário consegue suspender um funcionário e impedir o acesso dele aos clientes", async () => {
    const a = await company("suspend-team-owner@test.dev");
    const user = await createUser(db, "suspend-team-person@test.dev");
    await db.query(
      "insert into tenant_users(tenant_id,user_id,role) values($1,$2,'receptionist')",
      [a.tenant, user],
    );
    await asUser(db, a.user, (tx) =>
      tx.query("select save_team_member($1,$2,'receptionist',false,'[]')", [a.tenant, user]),
    );
    const result = await asUser(db, user, (tx) =>
      tx.query<{ allowed: boolean }>("select can_access($1,'clients','read') as allowed", [
        a.tenant,
      ]),
    );
    expect(result.rows[0]?.allowed).toBe(false);
  });
  it("A recepcionista não consegue alterar suas próprias permissões", async () => {
    const a = await company("self-team-owner@test.dev");
    const user = await createUser(db, "self-team-person@test.dev");
    await db.query(
      "insert into tenant_users(tenant_id,user_id,role) values($1,$2,'receptionist')",
      [a.tenant, user],
    );
    await expect(
      asUser(db, user, (tx) =>
        tx.query("select save_team_member($1,$2,'admin',true,'[]')", [a.tenant, user]),
      ),
    ).rejects.toThrow(/autorizado/);
  });
  it("O financeiro não consegue consultar clientes sem autorização individual", async () => {
    const a = await company("finance-owner@test.dev");
    const user = await createUser(db, "finance-person@test.dev");
    await db.query("insert into tenant_users(tenant_id,user_id,role) values($1,$2,'finance')", [
      a.tenant,
      user,
    ]);
    const result = await asUser(db, user, (tx) =>
      tx.query<{ allowed: boolean }>("select can_access($1,'clients','read') as allowed", [
        a.tenant,
      ]),
    );
    expect(result.rows[0]?.allowed).toBe(false);
  });
  it("O proprietário não recebe acesso clínico automático mesmo com o módulo contratado", async () => {
    const a = await company("clinical@test.dev");
    await db.query("insert into tenant_modules(tenant_id,module_key) values($1,'clinical')", [
      a.tenant,
    ]);
    const result = await asUser(db, a.user, (tx) =>
      tx.query<{ allowed: boolean }>("select can_access($1,'clinical','read') as allowed", [
        a.tenant,
      ]),
    );
    expect(result.rows[0]?.allowed).toBe(false);
  });
});
describe("O painel global não permite acesso indevido por usuários de empresas", () => {
  it("O proprietário não consegue se promover a administrador global", async () => {
    const a = await company("escalation@test.dev");
    await expect(
      asUser(db, a.user, (tx) =>
        tx.query("insert into user_roles(user_id,role) values($1,'super_admin')", [a.user]),
      ),
    ).rejects.toThrow(/row-level security/);
  });
  it("Metadados editáveis não concedem acesso global ao proprietário", async () => {
    const a = await company("metadata@test.dev");
    await db.query(
      "update auth.users set raw_user_meta_data='{" + '"role":"super_admin"' + "}' where id=$1",
      [a.user],
    );
    const result = await asUser(db, a.user, (tx) =>
      tx.query<{ allowed: boolean }>("select is_super_admin() as allowed"),
    );
    expect(result.rows[0]?.allowed).toBe(false);
  });
});
describe("O cadastro por convite vincula corretamente o usuário à empresa", () => {
  it("O convidado é vinculado à empresa definida no convite e não escolhe outra", async () => {
    const a = await company("invite-owner@test.dev");
    const user = await createUser(db, "invite-person@test.dev");
    await db.query("update auth.users set email_confirmed_at=now() where id=$1", [user]);
    await db.query(
      "insert into invitations(tenant_id,email,role,token_hash,invited_by) values($1,'invite-person@test.dev','receptionist',encode(extensions.digest('secure-token','sha256'),'hex'),$2)",
      [a.tenant, a.user],
    );
    await asUser(db, user, (tx) => tx.query("select accept_invitation('secure-token')"));
    const result = await db.query<{ tenant_id: string }>(
      "select tenant_id from tenant_users where user_id=$1",
      [user],
    );
    expect(result.rows[0]?.tenant_id).toBe(a.tenant);
  });
  it("Um convite expirado não permite vincular uma pessoa à empresa", async () => {
    const a = await company("expired-owner@test.dev");
    const user = await createUser(db, "expired-person@test.dev");
    await db.query("update auth.users set email_confirmed_at=now() where id=$1", [user]);
    await db.query(
      "insert into invitations(tenant_id,email,role,token_hash,invited_by,expires_at) values($1,'expired-person@test.dev','receptionist',encode(extensions.digest('expired-token','sha256'),'hex'),$2,now()-interval '1 day')",
      [a.tenant, a.user],
    );
    await expect(
      asUser(db, user, (tx) => tx.query("select accept_invitation('expired-token')")),
    ).rejects.toThrow(/Convite inválido/);
  });
});
describe("As alterações importantes são registradas na auditoria", () => {
  it("O cadastro de um cliente registra a empresa e o responsável pela operação", async () => {
    const a = await company("audit-owner@test.dev");
    await asUser(db, a.user, (tx) =>
      tx.query(
        "insert into clients(tenant_id,name,phone) values($1,'Cliente auditado','11999999997')",
        [a.tenant],
      ),
    );
    const result = await db.query<{ actor_id: string; action: string }>(
      "select actor_id,action from audit_logs where tenant_id=$1 and entity='clients'",
      [a.tenant],
    );
    expect(result.rows[0]).toMatchObject({ actor_id: a.user, action: "INSERT" });
  });
  it("O proprietário não consegue alterar registros de auditoria", async () => {
    const a = await company("audit-tamper@test.dev");
    const result = await asUser(db, a.user, (tx) =>
      tx.query("update audit_logs set action='false' where tenant_id=$1 returning id", [a.tenant]),
    );
    expect(result.rows).toEqual([]);
  });
});
