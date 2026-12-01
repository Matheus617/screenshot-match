// @vitest-environment node
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { testDb, asUser, createUser } from "./db";
import { agendaFixture } from "./agenda-fixture";
let db: PGlite;
beforeAll(async () => {
  db = await testDb();
  await db.query("insert into storage.buckets(id,name) values('clinical-documents','clinical-documents') on conflict do nothing");
}, 30_000);
afterAll(async () => {
  await db?.close();
});
async function clinic(label: string, authorize = true) {
  const a = await agendaFixture(db, label);
  await db.query("insert into tenant_modules(tenant_id,module_key) values($1,'clinical')", [a.tenant]);
  if (authorize) await asUser(db, a.user, (tx) => tx.query("select set_own_clinical_access($1,true)", [a.tenant]));
  const t = await asUser(db, a.user, (tx) =>
    tx.query<{ id: string }>(
      `insert into anamnesis_templates(tenant_id,name,questions) values($1,'Inicial','[{"id":"q1","label":"Alergias?","type":"yes_no","required":true}]') returning id`,
      [a.tenant],
    ),
  ).catch(() => null);
  return { ...a, template: t?.rows[0]?.id };
}
const note = (a: { tenant: string; branch: string; client: string }, user: string) =>
  asUser(db, user, (tx) =>
    tx.query("insert into clinical_entries(tenant_id,branch_id,client_id,description) values($1,$2,$3,'Evolução') returning id", [a.tenant, a.branch, a.client]),
  );

describe("Somente pessoas autorizadas consultam dados clínicos", () => {
  it("O proprietário só registra dados clínicos depois de ativar a própria autorização", async () => {
    const a = await clinic("clin-optin", false);
    await expect(note(a, a.user)).rejects.toThrow();
    await asUser(db, a.user, (tx) => tx.query("select set_own_clinical_access($1,true)", [a.tenant]));
    await expect(note(a, a.user)).resolves.toBeTruthy();
  });
  it("Uma recepcionista sem permissão clínica não vê os registros do prontuário", async () => {
    const a = await clinic("clin-recep");
    await note(a, a.user);
    const r = await createUser(db, "recep-clin@test.dev");
    await db.query("insert into tenant_users(tenant_id,user_id,role) values($1,$2,'receptionist')", [a.tenant, r]);
    const rows = await asUser(db, r, (tx) => tx.query("select id from clinical_entries where tenant_id=$1", [a.tenant]));
    expect(rows.rows).toHaveLength(0);
  });
  it("Uma profissional com permissão clínica individual vê os registros", async () => {
    const a = await clinic("clin-prof");
    await note(a, a.user);
    const p = await createUser(db, "prof-clin@test.dev");
    await db.query("insert into tenant_users(tenant_id,user_id,role) values($1,$2,'professional')", [a.tenant, p]);
    await db.query("insert into user_permissions(tenant_id,user_id,module_key,action,allowed) values($1,$2,'clinical','read',true)", [a.tenant, p]);
    const rows = await asUser(db, p, (tx) => tx.query("select id from clinical_entries where tenant_id=$1", [a.tenant]));
    expect(rows.rows).toHaveLength(1);
  });
  it("Outra empresa não envia arquivos para a pasta clínica desta empresa", async () => {
    const a = await clinic("clin-file-a");
    const b = await clinic("clin-file-b");
    await expect(
      asUser(db, b.user, (tx) =>
        tx.query("insert into storage.objects(bucket_id,name) values('clinical-documents',$1)", [`${a.tenant}/${a.branch}/${a.client}/x.pdf`]),
      ),
    ).rejects.toThrow();
  });
});

describe("Anamneses preenchidas preservam as versões anteriores", () => {
  it("Uma correção cria a versão 2 e mantém a versão 1 intacta", async () => {
    const a = await clinic("clin-version");
    const ins = (sql: string, params: unknown[]) => asUser(db, a.user, (tx) => tx.query<{ id: string; version: number }>(sql, params));
    const v1 = await ins(
      `insert into anamnesis_responses(tenant_id,branch_id,client_id,template_id,answers) values($1,$2,$3,$4,'{"q1":true}') returning id,version`,
      [a.tenant, a.branch, a.client, a.template],
    );
    const v2 = await ins(
      `insert into anamnesis_responses(tenant_id,branch_id,client_id,template_id,answers,previous_id) values($1,$2,$3,$4,'{"q1":false}',$5) returning id,version`,
      [a.tenant, a.branch, a.client, a.template, v1.rows[0]!.id],
    );
    expect(v2.rows[0]?.version).toBe(2);
    const old = await db.query<{ answers: Record<string, unknown> }>("select answers from anamnesis_responses where id=$1", [v1.rows[0]!.id]);
    expect(old.rows[0]?.answers).toEqual({ q1: true });
  });
  it("Ninguém altera uma anamnese já preenchida", async () => {
    const a = await clinic("clin-noedit");
    const v1 = await asUser(db, a.user, (tx) =>
      tx.query<{ id: string }>(`insert into anamnesis_responses(tenant_id,branch_id,client_id,template_id,answers) values($1,$2,$3,$4,'{}') returning id`, [a.tenant, a.branch, a.client, a.template]),
    );
    await asUser(db, a.user, (tx) => tx.query(`update anamnesis_responses set answers='{"q1":true}' where id=$1`, [v1.rows[0]!.id])).catch(() => null);
    await asUser(db, a.user, (tx) => tx.query("delete from anamnesis_responses where id=$1", [v1.rows[0]!.id])).catch(() => null);
    const row = await db.query<{ answers: Record<string, unknown> }>("select answers from anamnesis_responses where id=$1", [v1.rows[0]!.id]);
    expect(row.rows[0]?.answers).toEqual({});
  });
});

describe("Anamneses exigem as respostas obrigatórias", () => {
  it("Uma anamnese com pergunta obrigatória sem resposta é recusada", async () => {
    const { missingAnswers } = await import("@/lib/clinical.schemas");
    const qs = [
      { id: "a", label: "Alergias?", type: "yes_no" as const, required: true, options: [] },
      { id: "b", label: "Peso", type: "number" as const, required: false, options: [] },
    ];
    expect(missingAnswers(qs, { b: 3 })).toEqual(["Alergias?"]);
    expect(missingAnswers(qs, { a: false })).toEqual([]);
  });
});
