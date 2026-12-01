import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Clock, UserRound, MapPin } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { planRecurrence, saveAppointment } from "@/lib/agenda.functions";
import {
  appointmentSchema,
  appointmentStatuses,
  statusLabels,
  endTime,
  recurrenceDates,
  recurrenceFrequencies,
  recurrenceLabels,
  type RecurrenceFrequency,
} from "@/lib/agenda.schemas";
import { money } from "@/lib/central.schemas";
import type { AgendaData, Appointment } from "@/lib/agenda-options";

export function AppointmentEditor({
  tenant,
  data,
  visit,
  date,
  close,
  done,
  preset,
}: {
  tenant: string;
  data: AgendaData;
  visit: Appointment | null;
  date: string;
  close: () => void;
  done: () => void;
  preset?: { client_id: string; animal_id: string };
}) {
  const branch = data.branch;
  const resources = data.resources;
  const [client, setClient] = useState(visit?.client_id ?? preset?.client_id ?? "");
  const [animal, setAnimal] = useState(visit?.animal_id ?? preset?.animal_id ?? "");
  const [professional, setProfessional] = useState(visit?.professional_id ?? "");
  const [service, setService] = useState(visit?.service_id ?? "");
  const [day, setDay] = useState(visit?.starts_at.slice(0, 10) ?? date);
  const [time, setTime] = useState(visit?.starts_at.slice(11, 16) ?? "09:00");
  const [room, setRoom] = useState(visit?.room ?? "");
  const [status, setStatus] = useState<Appointment["status"]>(visit?.status ?? "booked");
  const [notes, setNotes] = useState(visit?.notes ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const save = useServerFn(saveAppointment);
  const recur = useServerFn(planRecurrence);
  const [frequency, setFrequency] = useState<RecurrenceFrequency | "single">("single");
  const [sessions, setSessions] = useState(4);
  const [plan, setPlan] = useState<{
    key: string;
    rows: { starts_at: string; ok: boolean; reason: string }[];
  } | null>(null);
  const recurring = !visit && data.recurrence && frequency !== "single";
  const planKey = [client, animal, professional, service, day, time, room, frequency, sessions].join("|");
  const currentPlan = plan?.key === planKey ? plan.rows : null;
  const qc = useQueryClient();
  const tutorAnimals = (resources.animals ?? []).filter((a) => a.client_id === client);
  const selectedService = resources.services.find((s) => s.id === service);
  const unchanged =
    visit &&
    visit.service_id === service &&
    visit.professional_id === professional &&
    visit.client_id === client &&
    visit.starts_at.slice(0, 16) === `${day}T${time}`;
  const duration = unchanged ? visit.duration_minutes : (selectedService?.duration_minutes ?? 0);
  const price = unchanged ? Number(visit.price) : (selectedService?.price ?? 0);
  const starts = `${day}T${time}:00`;
  const clientName = resources.clients.find((c) => c.id === client)?.name ?? visit?.client_name;
  const professionalName =
    resources.professionals.find((p) => p.id === professional)?.name ?? visit?.professional_name;
  const available = resources.schedules.filter(
    (s) => s.professional_id === professional && s.weekday === new Date(`${day}T12:00:00`).getDay(),
  );
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!branch) return;
    setBusy(true);
    setError("");
    try {
      if (recurring) {
        const starts = currentPlan
          ? currentPlan.map((r) => `${r.starts_at.slice(0, 16)}:00`)
          : recurrenceDates(`${day}T${time}:00`, frequency, sessions);
        const confirm = !!currentPlan && currentPlan.every((r) => r.ok);
        const base = {
          tenant_id: tenant,
          branch_id: branch.id,
          client_id: client,
          animal_id: animal || null,
          professional_id: professional,
          service_id: service,
          room,
          notes,
          frequency,
          starts,
        };
        if (!confirm) {
          const checked = await recur({ data: { ...base, dry_run: true } });
          setPlan({ key: planKey, rows: checked.results });
          return;
        }
        await recur({ data: { ...base, dry_run: false } });
        await qc.invalidateQueries({ queryKey: ["agenda", tenant] });
        done();
        return;
      }
      await save({
        data: appointmentSchema.parse({
          ...(visit ? { id: visit.id } : {}),
          tenant_id: tenant,
          branch_id: branch.id,
          client_id: client,
          animal_id: animal || null,
          professional_id: professional,
          service_id: service,
          starts_at: starts,
          room,
          status,
          notes,
        }),
      });
      await qc.invalidateQueries({ queryKey: ["agenda", tenant] });
      done();
    } catch (e) {
      setError(
        e instanceof Error && !e.message.startsWith("[")
          ? e.message
          : "Confira todos os campos da visita.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{visit ? "Editar visita" : "Nova visita"}</DialogTitle>
          <DialogDescription>{branch?.name}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-5">
          <label className="form-label">
            Cliente
            <select
              aria-label="Cliente"
              className="form-select"
              required
              value={client}
              onChange={(e) => {
                setClient(e.target.value);
                setAnimal("");
              }}
            >
              <option value="" disabled>
                Selecione o cliente
              </option>
              {visit && !resources.clients.some((c) => c.id === visit.client_id) && (
                <option value={visit.client_id}>{visit.client_name}</option>
              )}
              {resources.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.phone}
                </option>
              ))}
            </select>
          </label>
          {(tutorAnimals.length > 0 || animal) && (
            <label className="form-label">
              Animal
              <select
                aria-label="Animal"
                className="form-select"
                value={animal}
                onChange={(e) => setAnimal(e.target.value)}
              >
                <option value="">Sem animal vinculado</option>
                {animal && !tutorAnimals.some((a) => a.id === animal) && (
                  <option value={animal}>Animal vinculado (inativo)</option>
                )}
                {tutorAnimals.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {a.species}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="form-label">
              Profissional
              <select
                aria-label="Profissional"
                className="form-select"
                required
                value={professional}
                onChange={(e) => {
                  setProfessional(e.target.value);
                  setRoom(
                    resources.professionals.find((p) => p.id === e.target.value)?.default_room ??
                      "",
                  );
                }}
              >
                <option value="" disabled>
                  Selecione
                </option>
                {visit && !resources.professionals.some((p) => p.id === visit.professional_id) && (
                  <option value={visit.professional_id}>{visit.professional_name}</option>
                )}
                {resources.professionals.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-label">
              Serviço
              <select
                aria-label="Serviço"
                className="form-select"
                required
                value={service}
                onChange={(e) => setService(e.target.value)}
              >
                <option value="" disabled>
                  Selecione
                </option>
                {visit && !resources.services.some((s) => s.id === visit.service_id) && (
                  <option value={visit.service_id}>{visit.service_name}</option>
                )}
                {resources.services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {s.duration_minutes} min
                  </option>
                ))}
              </select>
            </label>
            <label className="form-label">
              Data
              <Input
                aria-label="Data da visita"
                type="date"
                required
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </label>
            <label className="form-label">
              Início
              <Input
                aria-label="Início da visita"
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </label>
            <label className="form-label">
              Sala
              <Input
                aria-label="Sala"
                maxLength={100}
                value={room}
                onChange={(e) => setRoom(e.target.value)}
              />
            </label>
            <label className="form-label">
              Situação
              <select
                aria-label="Situação da visita"
                className="form-select"
                value={status}
                onChange={(e) => {
                  const selected = appointmentStatuses.find((s) => s === e.target.value);
                  if (selected) setStatus(selected);
                }}
              >
                {appointmentStatuses.map((s) => (
                  <option key={s} value={s}>
                    {statusLabels[s]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {professional && (
            <div className="text-xs text-muted-foreground">
              Disponibilidade nesta data:{" "}
              {available.length
                ? available
                    .map((s) => `${s.starts_at.slice(0, 5)}–${s.ends_at.slice(0, 5)}`)
                    .join(" · ")
                : "sem horário de atendimento cadastrado"}
            </div>
          )}
          <label className="form-label">
            Observações
            <textarea
              aria-label="Observações"
              maxLength={5000}
              className="rounded-md border border-input bg-background p-3 min-h-20 text-sm"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          <section className="border-y py-4 grid gap-2 text-sm">
            <h3 className="font-semibold">Resumo da visita</h3>
            <div className="flex gap-2 items-start">
              <UserRound size={16} className="text-muted-foreground shrink-0" />
              <span>
                {clientName ?? "—"} · {professionalName ?? "—"}
              </span>
            </div>
            <div className="flex gap-2 items-start">
              <Clock size={16} className="text-muted-foreground shrink-0" />
              <span>
                {day ? format(new Date(`${day}T12:00:00`), "dd/MM/yyyy") : "—"} · {time || "—"}–
                {duration ? endTime(starts, duration) : "—"} · {duration} min
              </span>
            </div>
            <div className="flex gap-2 items-start">
              <MapPin size={16} className="text-muted-foreground shrink-0" />
              <span>
                {branch?.name}
                {room ? ` · ${room}` : ""}
              </span>
            </div>
            <div className="font-semibold">
              {selectedService?.name ?? visit?.service_name ?? "—"} · {money(price)}
            </div>
          </section>
          {!visit && data.recurrence && (
            <section className="grid gap-3 border-t pt-4" aria-label="Recorrência">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="form-label">
                  Recorrência
                  <select
                    aria-label="Recorrência"
                    className="form-select"
                    value={frequency}
                    onChange={(e) => {
                      const f = recurrenceFrequencies.find((x) => x === e.target.value);
                      setFrequency(f ?? "single");
                    }}
                  >
                    {(["single", ...recurrenceFrequencies] as const).map((f) => (
                      <option key={f} value={f}>
                        {recurrenceLabels[f]}
                      </option>
                    ))}
                  </select>
                </label>
                {recurring && (
                  <label className="form-label">
                    Sessões adquiridas
                    <Input
                      aria-label="Sessões adquiridas"
                      type="number"
                      min={2}
                      max={52}
                      value={sessions}
                      onChange={(e) =>
                        setSessions(Math.min(52, Math.max(2, Number(e.target.value) || 2)))
                      }
                    />
                  </label>
                )}
              </div>
              {recurring && currentPlan && (
                <div className="grid gap-2 text-sm">
                  <p className={currentPlan.every((r) => r.ok) ? "text-success" : "text-warning"}>
                    {currentPlan.every((r) => r.ok)
                      ? `Todas as ${currentPlan.length} sessões estão disponíveis.`
                      : `${currentPlan.filter((r) => !r.ok).length} sessão(ões) com conflito. Ajuste a data ou o horário e verifique novamente.`}
                  </p>
                  <ol className="grid gap-2">
                    {currentPlan.map((r, i) => (
                      <li
                        key={i}
                        className="grid grid-cols-[2rem_minmax(0,1fr)] sm:grid-cols-[2rem_12rem_minmax(0,1fr)] items-center gap-2"
                      >
                        <span className="text-muted-foreground">{i + 1}.</span>
                        <Input
                          aria-label={`Sessão ${i + 1}`}
                          type="datetime-local"
                          value={r.starts_at.slice(0, 16)}
                          onChange={(e) =>
                            setPlan({
                              key: planKey,
                              rows: currentPlan.map((x, j) =>
                                j === i
                                  ? {
                                      starts_at: e.target.value,
                                      ok: false,
                                      reason: "Verifique novamente",
                                    }
                                  : x,
                              ),
                            })
                          }
                        />
                        <span
                          className={`col-start-2 sm:col-start-auto ${r.ok ? "text-success" : "text-destructive"}`}
                        >
                          {r.ok ? "Disponível" : r.reason}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </section>
          )}
          {error && (
            <div
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              {error}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={close}>
              Cancelar
            </Button>
            <Button disabled={busy || !branch?.write}>
              {busy
                ? "Salvando…"
                : recurring
                  ? currentPlan?.every((r) => r.ok)
                    ? `Criar ${currentPlan.length} sessões`
                    : "Verificar horários"
                  : "Salvar visita"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
