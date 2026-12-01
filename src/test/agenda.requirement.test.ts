// @vitest-environment node
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { testDb, asUser } from "./db";
import { agendaFixture, insertVisit } from "./agenda-fixture";
let db: PGlite;
beforeAll(async () => {
  db = await testDb();
}, 30_000);
afterAll(async () => {
  await db?.close();
});
describe("Não é permitido sobrepor visitas do mesmo profissional ou da mesma sala", () => {
  it("A recepção não consegue agendar duas visitas sobrepostas para a mesma profissional", async () => {
    const a = await agendaFixture(db, "overlap-professional");
    await asUser(db, a.user, (tx) => insertVisit(tx, a, "09:00"));
    await expect(asUser(db, a.user, (tx) => insertVisit(tx, a, "09:30"))).rejects.toThrow(
      /exclusion constraint/,
    );
  });
  it("A recepção não consegue agendar profissionais diferentes na mesma sala e horário", async () => {
    const a = await agendaFixture(db, "overlap-room");
    await asUser(db, a.user, (tx) => insertVisit(tx, a, "09:00", " Sala 1 "));
    await expect(
      asUser(db, a.user, (tx) => insertVisit(tx, a, "09:30", "sala 1", a.otherProfessional)),
    ).rejects.toThrow(/exclusion constraint/);
  });
  it("A recepção pode iniciar a próxima visita exatamente no término da anterior", async () => {
    const a = await agendaFixture(db, "overlap-adjacent");
    await asUser(db, a.user, (tx) => insertVisit(tx, a, "09:00", "Sala 1"));
    expect(
      (await asUser(db, a.user, (tx) => insertVisit(tx, a, "09:45", "Sala 1"))).rows,
    ).toHaveLength(1);
  });
  it("A recepção pode reutilizar o horário de uma visita cancelada sem apagar seu histórico", async () => {
    const a = await agendaFixture(db, "overlap-cancelled");
    const visit = await asUser(db, a.user, (tx) => insertVisit(tx, a, "09:00", "Sala 1"));
    await asUser(db, a.user, (tx) =>
      tx.query("update appointments set status='cancelled' where id=$1", [visit.rows[0]?.id]),
    );
    expect(
      (await asUser(db, a.user, (tx) => insertVisit(tx, a, "09:00", "Sala 1"))).rows,
    ).toHaveLength(1);
    expect(
      (
        await db.query<{ status: string }>("select status from appointments where id=$1", [
          visit.rows[0]?.id,
        ])
      ).rows[0]?.status,
    ).toBe("cancelled");
  });
});
describe("O término da visita é calculado pela duração do serviço", () => {
  it("Uma visita de 45 minutos iniciada às 09h termina às 09h45, mesmo com outro término enviado", async () => {
    const a = await agendaFixture(db, "duration-service");
    const result = await asUser(db, a.user, (tx) => insertVisit(tx, a, "09:00"));
    expect(result.rows[0]?.duration_minutes).toBe(45);
    const end = await db.query<{ time: string }>(
      "select ends_at::time::text as time from appointments where id=$1",
      [result.rows[0]?.id],
    );
    expect(end.rows[0]?.time).toBe("09:45:00");
  });
  it("Uma alteração de preço ou duração no catálogo não muda uma visita já registrada", async () => {
    const a = await agendaFixture(db, "duration-snapshot");
    const visit = await asUser(db, a.user, (tx) => insertVisit(tx, a, "09:00"));
    await db.query("update services set duration_minutes=90,price=250 where id=$1", [a.service]);
    await asUser(db, a.user, (tx) =>
      tx.query("update appointments set status='confirmed',duration_minutes=5 where id=$1", [
        visit.rows[0]?.id,
      ]),
    );
    const result = await db.query<{ duration_minutes: number; price: string }>(
      "select duration_minutes,price from appointments where id=$1",
      [visit.rows[0]?.id],
    );
    expect(result.rows[0]?.duration_minutes).toBe(45);
    expect(Number(result.rows[0]?.price)).toBe(125.5);
  });
});
describe("As visitas respeitam a disponibilidade do profissional e o funcionamento da unidade", () => {
  it("A recepção não consegue agendar antes do início do atendimento da profissional", async () => {
    const a = await agendaFixture(db, "availability-professional");
    await expect(asUser(db, a.user, (tx) => insertVisit(tx, a, "08:30"))).rejects.toThrow(
      /horário de atendimento/,
    );
  });
  it("A recepção não consegue agendar uma visita que termine depois do fechamento da unidade", async () => {
    const a = await agendaFixture(db, "availability-branch");
    await db.query(
      "insert into branch_weekly_hours(tenant_id,branch_id,weekday,starts_at,ends_at) values($1,$2,1,'10:00','12:00')",
      [a.tenant, a.branch],
    );
    await expect(asUser(db, a.user, (tx) => insertVisit(tx, a, "11:30"))).rejects.toThrow(
      /funcionamento/,
    );
  });
});
