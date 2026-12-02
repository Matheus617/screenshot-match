// @vitest-environment node
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { testDb, asUser, createUser } from "./db";
import { agendaFixture } from "./agenda-fixture";
let db: PGlite;
function firstId(rows: { id: string }[]) { const id = rows[0]?.id; if (!id) throw new Error("Missing row"); return id; }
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
  it("Um administrador sem autorização clínica não lê respostas sensíveis pela auditoria", async () => {
    const a = await clinic("clin-audit");
    await note(a, a.user);
    const admin = await createUser(db, "admin-clin@test.dev");
    await db.query("insert into tenant_users(tenant_id,user_id,role) values($1,$2,'admin')", [a.tenant, admin]);
    const rows = await asUser(db, admin, (tx) => tx.query<{changes: unknown}>("select changes from audit_logs where tenant_id=$1 and entity='clinical_entries'", [a.tenant]));
    expect(rows.rows).toHaveLength(1);
    expect(JSON.stringify(rows.rows)).not.toContain("Evolução");
  });
  it("Uma profissional autorizada encontra a sua unidade sem permissão de cadastro", async () => {
    const a = await clinic("clin-branch");
    const p = await createUser(db, "clin-only@test.dev");
    await db.query("insert into tenant_users(tenant_id,user_id,role) values($1,$2,'professional')", [a.tenant,p]);
    await db.query("insert into user_permissions(tenant_id,user_id,module_key,action,branch_id,allowed) values($1,$2,'clinical','read',$3,true)",[a.tenant,p,a.branch]);
    const rows = await asUser(db,p,tx=>tx.query("select id from branches where id=$1",[a.branch]));
    expect(rows.rows).toHaveLength(1);
  });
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
      [a.tenant, a.branch, a.client, a.template, firstId(v1.rows)],
    );
    expect(v2.rows[0]?.version).toBe(2);
    const old = await db.query<{ answers: Record<string, unknown> }>("select answers from anamnesis_responses where id=$1", [firstId(v1.rows)]);
    expect(old.rows[0]?.answers).toEqual({ q1: true });
  });
  it("Ninguém altera uma anamnese já preenchida", async () => {
    const a = await clinic("clin-noedit");
    const v1 = await asUser(db, a.user, (tx) =>
      tx.query<{ id: string }>(`insert into anamnesis_responses(tenant_id,branch_id,client_id,template_id,answers) values($1,$2,$3,$4,'{"q1":false}') returning id`, [a.tenant, a.branch, a.client, a.template]),
    );
    await asUser(db, a.user, (tx) => tx.query(`update anamnesis_responses set answers='{"q1":true}' where id=$1`, [firstId(v1.rows)])).catch(() => null);
    await asUser(db, a.user, (tx) => tx.query("delete from anamnesis_responses where id=$1", [firstId(v1.rows)])).catch(() => null);
    const row = await db.query<{ answers: Record<string, unknown> }>("select answers from anamnesis_responses where id=$1", [firstId(v1.rows)]);
    expect(row.rows[0]?.answers).toEqual({ q1: false });
  });
});

describe("Anamneses exigem as respostas obrigatórias", () => {
  it("Uma pessoa autorizada não salva uma anamnese sem responder a pergunta obrigatória", async () => {
    const a = await clinic("clin-required");
    await expect(asUser(db,a.user,tx=>tx.query(`insert into anamnesis_responses(tenant_id,branch_id,client_id,template_id,answers) values($1,$2,$3,$4,'{}')`, [a.tenant,a.branch,a.client,a.template]))).rejects.toThrow("Resposta obrigatória");
  });
  it("Uma pessoa autorizada pode responder não a uma pergunta obrigatória de sim ou não", async () => {
    const a = await clinic("clin-false");
    const r = await asUser(db,a.user,tx=>tx.query(`insert into anamnesis_responses(tenant_id,branch_id,client_id,template_id,answers) values($1,$2,$3,$4,'{"q1":false}') returning id`, [a.tenant,a.branch,a.client,a.template]));
    expect(r.rows).toHaveLength(1);
  });
});

describe("Documentos clínicos permanecem privados e limitados a 15 MB", () => {
  it("Uma pessoa autorizada abre o arquivo registrado no prontuário", async () => {
    const a=await clinic("clin-read-file");
    const path=`${a.tenant}/${a.branch}/${a.client}/exame.pdf`;
    await asUser(db,a.user,tx=>tx.query("insert into storage.objects(bucket_id,name) values('clinical-documents',$1)",[path]));
    await asUser(db,a.user,tx=>tx.query("insert into clinical_documents(tenant_id,branch_id,client_id,name,storage_path,mime_type,size_bytes) values($1,$2,$3,'exame.pdf',$4,'application/pdf',200)",[a.tenant,a.branch,a.client,path]));
    const r=await asUser(db,a.user,tx=>tx.query("select name from storage.objects where name=$1",[path]));
    expect(r.rows).toHaveLength(1);
    const denied=await asUser(db,null,tx=>tx.query("select name from storage.objects where name=$1",[path]));
    expect(denied.rows).toHaveLength(0);
  });
  it("Uma pessoa autorizada não registra um arquivo maior que 15 MB", async () => {
    const a=await clinic("clin-large"); const path=`${a.tenant}/${a.branch}/${a.client}/grande.pdf`;
    await asUser(db,a.user,tx=>tx.query("insert into storage.objects(bucket_id,name) values('clinical-documents',$1)",[path]));
    await expect(asUser(db,a.user,tx=>tx.query("insert into clinical_documents(tenant_id,branch_id,client_id,name,storage_path,mime_type,size_bytes) values($1,$2,$3,'grande.pdf',$4,'application/pdf',15728641)",[a.tenant,a.branch,a.client,path]))).rejects.toThrow();
  });
});
