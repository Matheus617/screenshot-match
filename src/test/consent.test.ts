// @vitest-environment node
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { testDb, asUser } from "./db";
import { agendaFixture } from "./agenda-fixture";
import { currentConsents } from "@/lib/consent.schemas";
let db: PGlite;
beforeAll(async () => {
  db = await testDb();
}, 30_000);
afterAll(async () => {
  await db?.close();
});
type F = Awaited<ReturnType<typeof agendaFixture>>;
const addTerm = (a: F, key?: string, body = "Autorizo o uso dos meus dados de saúde.") =>
  asUser(db, a.user, (tx) =>
    tx.query<{ id: string; term_key: string; version: number }>(
      `insert into consent_terms(tenant_id,${key ? "term_key," : ""}title,body) values($1,${key ? "$3," : ""}'Termo LGPD',$2) returning id,term_key,version`,
      key ? [a.tenant, body, key] : [a.tenant, body],
    ),
  ).then((r) => r.rows[0]!);
const consent = (a: F, term: string, status = "granted", client = a.client) =>
  asUser(db, a.user, (tx) =>
    tx.query("insert into client_consents(tenant_id,client_id,term_id,status,method) values($1,$2,$3,$4,'presencial') returning *", [a.tenant, client, term, status]),
  );
describe("termos de consentimento", () => {
  it("nova versão desativa a anterior e guarda o texto aceito", async () => {
    const a = await agendaFixture(db, "consent-version");
    const v1 = await addTerm(a);
    await consent(a, v1.id);
    const v2 = await addTerm(a, v1.term_key, "Texto revisado do termo de dados.");
    expect(v2.version).toBe(2);
    await expect(consent(a, v1.id)).rejects.toThrow();
    const r = await db.query<{ term_body: string; term_version: number }>("select term_body,term_version from client_consents where client_id=$1", [a.client]);
    expect(r.rows[0]).toMatchObject({ term_version: 1, term_body: "Autorizo o uso dos meus dados de saúde." });
  });
  it("registros não podem ser alterados nem apagados", async () => {
    const a = await agendaFixture(db, "consent-immutable");
    const t = await addTerm(a);
    await consent(a, t.id);
    await asUser(db, a.user, (tx) => tx.query("update client_consents set status='revoked'")).catch(() => null);
    await asUser(db, a.user, (tx) => tx.query("delete from client_consents")).catch(() => null);
    const r = await db.query("select status from client_consents where client_id=$1", [a.client]);
    expect(r.rows).toEqual([{ status: "granted" }]);
  });
  it("recusa termo ou cliente de outra empresa e esconde registros de outra empresa", async () => {
    const a = await agendaFixture(db, "consent-a");
    const b = await agendaFixture(db, "consent-b");
    const tb = await addTerm(b);
    await expect(consent(a, tb.id)).rejects.toThrow();
    const ta = await addTerm(a);
    await expect(consent(a, ta.id, "granted", b.client)).rejects.toThrow();
    await consent(b, tb.id);
    const seen = await asUser(db, a.user, (tx) => tx.query("select 1 from client_consents where tenant_id=$1", [b.tenant]));
    expect(seen.rows).toHaveLength(0);
  });
  it("a revogação mais recente prevalece", () => {
    const m = currentConsents([
      { term_key: "k", status: "granted", recorded_at: "2026-01-01T10:00:00Z" },
      { term_key: "k", status: "revoked", recorded_at: "2026-02-01T10:00:00Z" },
    ]);
    expect(m.get("k")?.status).toBe("revoked");
  });
});
