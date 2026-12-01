import type { PGlite, Transaction } from "@electric-sql/pglite";
import { createUser } from "./db";
export async function agendaFixture(db: PGlite, label: string) {
  const user = await createUser(db, `${label}@test.dev`);
  const t = await db.query<{ id: string }>(
    "insert into tenants(name,responsible_name,email) values('Empresa Ana','Ana',$1) returning id",
    [`${label}@test.dev`],
  );
  const tenant = t.rows[0]?.id;
  if (!tenant) throw new Error("Missing tenant");
  await db.query("insert into tenant_users(tenant_id,user_id,role) values($1,$2,'owner')", [
    tenant,
    user,
  ]);
  await db.query(
    "insert into tenant_modules(tenant_id,module_key) select $1,key from modules where key in ('branches','clients','professionals','services','agenda')",
    [tenant],
  );
  const b = await db.query<{ id: string }>(
    "insert into branches(tenant_id,name) values($1,'Centro') returning id",
    [tenant],
  );
  const branch = b.rows[0]?.id;
  if (!branch) throw new Error("Missing branch");
  const c = await db.query<{ id: string }>(
    "insert into clients(tenant_id,name,phone) values($1,'Cliente Clara','11999999999') returning id",
    [tenant],
  );
  const p = await db.query<{ id: string }>(
    "insert into professionals(tenant_id,branch_id,name) values($1,$2,'Ana'),($1,$2,'Bruna') returning id",
    [tenant, branch],
  );
  const s = await db.query<{ id: string }>(
    "insert into services(tenant_id,branch_id,name,duration_minutes,price) values($1,$2,'Consulta',45,125.50) returning id",
    [tenant, branch],
  );
  const client = c.rows[0]?.id,
    professional = p.rows[0]?.id,
    otherProfessional = p.rows[1]?.id,
    service = s.rows[0]?.id;
  if (!client || !professional || !otherProfessional || !service)
    throw new Error("Missing resource");
  await db.query(
    "insert into professional_schedules(tenant_id,professional_id,branch_id,weekday,starts_at,ends_at) select $1,p.id,$2,1,'09:00','18:00' from professionals p where tenant_id=$1",
    [tenant, branch],
  );
  return { user, tenant, branch, client, professional, otherProfessional, service };
}
export type AgendaFixture = Awaited<ReturnType<typeof agendaFixture>>;
export function insertVisit(
  tx: Transaction | PGlite,
  a: AgendaFixture,
  start: string,
  room = "",
  professional = a.professional,
) {
  return tx.query<{ id: string; ends_at: Date; duration_minutes: number }>(
    "insert into appointments(tenant_id,branch_id,client_id,professional_id,service_id,room,starts_at,ends_at,duration_minutes) values($1,$2,$3,$4,$5,$6,$7,$7,1) returning id,ends_at,duration_minutes",
    [a.tenant, a.branch, a.client, professional, a.service, room, `2026-12-07 ${start}`],
  );
}
