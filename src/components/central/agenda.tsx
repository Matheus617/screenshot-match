import { useState } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  addDays,
  eachDayOfInterval,
  endOfMonth,
  format,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  Download,
  Settings2,
  Clock,
  MapPin,
  Pencil,
  Check,
  X,
} from "lucide-react";
import { WorkspaceShell, workspaceOptions } from "./workspace";
import { Empty } from "./platform";
import { AppointmentEditor } from "./appointment-editor";
import { BranchHoursEditor } from "./branch-hours-editor";
import { VisitProducts } from "./visit-products";
import { SeriesSummary } from "./series-summary";
import { agendaOptions, type AgendaData, type Appointment } from "@/lib/agenda-options";
import {
  agendaRange,
  shiftAgenda,
  appointmentStatuses,
  statusLabels,
  type AgendaMode,
} from "@/lib/agenda.schemas";
import { changeAppointmentStatus } from "@/lib/agenda.functions";
import { money } from "@/lib/central.schemas";
import { Button } from "@/components/ui/button";
import { toCsv, downloadCsv } from "@/lib/csv";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

const tones: Record<string, string> = {
  booked: "border-primary/30 bg-accent text-accent-foreground",
  confirmed: "border-success/40 bg-success-soft text-success",
  arrived: "border-warning/40 bg-warning-soft text-warning",
  in_progress: "border-primary bg-primary text-primary-foreground",
  completed: "border-border bg-muted text-muted-foreground",
  cancelled: "border-destructive/30 bg-destructive/10 text-destructive",
  no_show: "border-destructive/30 bg-destructive/10 text-destructive",
};
export function AgendaPage() {
  const { data: w } = useSuspenseQuery(workspaceOptions);
  const members = w.memberships.filter((m) => m.active && m.tenants?.status === "active");
  const [selected, setSelected] = useState("");
  const tenant = members.find((m) => m.tenant_id === selected)?.tenant_id ?? members[0]?.tenant_id;
  return (
    <WorkspaceShell workspace={w} section="Agenda">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Operação da empresa</div>
          <h1>Agenda</h1>
        </div>
        {members.length > 1 && (
          <select
            className="form-select max-w-xs"
            aria-label="Empresa"
            value={tenant}
            onChange={(e) => setSelected(e.target.value)}
          >
            {members.map((m) => (
              <option key={m.tenant_id} value={m.tenant_id}>
                {m.tenants?.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {tenant ? (
        <AgendaWorkspace key={tenant} tenant={tenant} />
      ) : (
        <Empty
          icon={CalendarDays}
          title="Nenhuma empresa vinculada"
          text="A agenda pertence ao ambiente de cada empresa."
        />
      )}
    </WorkspaceShell>
  );
}
function AgendaWorkspace({ tenant }: { tenant: string }) {
  const [date, setDate] = useState(() => new Date());
  const [mode, setMode] = useState<AgendaMode>("day");
  const [branch, setBranch] = useState("");
  const range = agendaRange(date, mode);
  const { data } = useSuspenseQuery(
    agendaOptions(tenant, range.from, range.to, branch || undefined),
  );
  return (
    <AgendaPanel
      tenant={tenant}
      data={data}
      date={date}
      mode={mode}
      setDate={setDate}
      setMode={setMode}
      setBranch={setBranch}
    />
  );
}
export function AgendaPanel({
  tenant,
  data,
  date,
  mode,
  setDate,
  setMode,
  setBranch,
}: {
  tenant: string;
  data: AgendaData;
  date: Date;
  mode: AgendaMode;
  setDate: (d: Date) => void;
  setMode: (m: AgendaMode) => void;
  setBranch: (b: string) => void;
}) {
  const [professional, setProfessional] = useState("");
  const [room, setRoom] = useState("");
  const [status, setStatus] = useState("");
  const [editor, setEditor] = useState<{ visit: Appointment | null; date: string } | null>(null);
  const [detail, setDetail] = useState<Appointment | null>(null);
  const [hours, setHours] = useState(false);
  const [notice, setNotice] = useState("");
  if (!data.branch)
    return (
      <Empty
        icon={CalendarDays}
        title="Agenda indisponível"
        text="Cadastre uma unidade e confira a contratação do módulo e suas permissões com o responsável pela empresa."
      />
    );
  const branch = data.branch;
  const rooms = [
    ...new Set(
      [
        ...data.resources.professionals.map((p) => p.default_room),
        ...data.appointments.map((a) => a.room),
      ].filter(Boolean),
    ),
  ];
  const appointments = data.appointments.filter(
    (a) =>
      (!professional || a.professional_id === professional) &&
      (!room || a.room === room) &&
      (!status || a.status === status),
  );
  const dateKey = format(date, "yyyy-MM-dd");
  const openVisit = (a: Appointment) => setDetail(a);
  function newVisit(day = dateKey) {
    setEditor({ visit: null, date: day });
  }
  const dayAppointments = (day: Date) =>
    appointments.filter((a) => a.starts_at.slice(0, 10) === format(day, "yyyy-MM-dd"));
  const weekStart = startOfWeek(date, { weekStartsOn: 1 });
  const days =
    mode === "week"
      ? Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
      : mode === "month"
        ? eachDayOfInterval({ start: startOfMonth(date), end: endOfMonth(date) })
        : [date];
  const heading =
    mode === "month"
      ? format(date, "MMMM 'de' yyyy", { locale: ptBR })
      : mode === "week"
        ? `${format(weekStart, "dd/MM")} – ${format(addDays(weekStart, 6), "dd/MM/yyyy")}`
        : format(date, "EEEE, dd 'de' MMMM", { locale: ptBR });
  function visitButton(a: Appointment, compact = false) {
    return (
      <Button
        key={a.id}
        variant="outline"
        onClick={() => openVisit(a)}
        aria-label={`Abrir visita de ${a.client_name} às ${a.starts_at.slice(11, 16)}`}
        className={`w-full h-auto min-h-12 text-left justify-start whitespace-normal rounded-md p-3 ${tones[a.status] ?? tones["booked"]}`}
      >
        <div className="min-w-0 w-full">
          <div className="flex flex-wrap justify-between gap-x-2 gap-y-1 text-xs">
            <span className="font-semibold">
              {a.starts_at.slice(11, 16)}–{a.ends_at.slice(11, 16)}
            </span>
            <span>{statusLabels[a.status as keyof typeof statusLabels]}</span>
          </div>
          <div className="font-semibold text-sm mt-1 break-words">{a.client_name}</div>
          {!compact && (
            <>
              <div className="text-xs mt-1 break-words">{a.service_name}</div>
              <div className="text-xs mt-1 break-words">
                {a.professional_name}
                {a.room ? ` · ${a.room}` : ""}
              </div>
            </>
          )}
        </div>
      </Button>
    );
  }
  return (
    <>
      {notice && (
        <div role="status" className="text-sm text-primary border-l-2 border-primary pl-3 mb-4">
          {notice}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2">
          <CalendarDays className="text-primary" size={20} />
          <span className="font-semibold">{branch.name}</span>
          <span className="text-xs text-muted-foreground">{appointments.length} visitas</span>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={!appointments.length}
            onClick={() =>
              downloadCsv(
                "agenda",
                toCsv(
                  [
                    "Data",
                    "Início",
                    "Término",
                    "Cliente",
                    "Profissional",
                    "Serviço",
                    "Sala",
                    "Duração (min)",
                    "Valor",
                    "Situação",
                    "Observações",
                  ],
                  appointments.map((a) => [
                    a.starts_at.slice(0, 10).split("-").reverse().join("/"),
                    a.starts_at.slice(11, 16),
                    a.ends_at.slice(11, 16),
                    a.client_name,
                    a.professional_name,
                    a.service_name,
                    a.room,
                    a.duration_minutes,
                    money(a.price),
                    statusLabels[a.status as keyof typeof statusLabels],
                    a.notes,
                  ]),
                ),
              )
            }
          >
            <Download />
            Exportar CSV
          </Button>
          {branch.manageHours && (
            <Button
              size="icon"
              variant="outline"
              aria-label="Funcionamento da unidade"
              title="Funcionamento da unidade"
              onClick={() => setHours(true)}
            >
              <Settings2 />
            </Button>
          )}
          {branch.write && branch.active && (
            <Button onClick={() => newVisit()}>
              <Plus />
              Nova visita
            </Button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <select
          className="form-select sm:max-w-52"
          aria-label="Unidade da agenda"
          value={branch.id}
          onChange={(e) => {
            setBranch(e.target.value);
            setProfessional("");
            setRoom("");
          }}
        >
          {data.branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
              {!b.active ? " (inativa)" : ""}
            </option>
          ))}
        </select>
        <select
          aria-label="Filtrar profissional"
          className="form-select sm:max-w-52"
          value={professional}
          onChange={(e) => setProfessional(e.target.value)}
        >
          <option value="">Todos os profissionais</option>
          {[
            ...new Map(
              [
                ...data.resources.professionals,
                ...data.appointments.map((a) => ({
                  id: a.professional_id,
                  name: a.professional_name,
                })),
              ].map((p) => [p.id, p]),
            ).values(),
          ].map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filtrar sala"
          className="form-select sm:max-w-40"
          value={room}
          onChange={(e) => setRoom(e.target.value)}
        >
          <option value="">Todas as salas</option>
          {rooms.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <select
          aria-label="Filtrar situação"
          className="form-select sm:max-w-48"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">Todas as situações</option>
          {appointmentStatuses.map((s) => (
            <option key={s} value={s}>
              {statusLabels[s]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap justify-between gap-3 border-y py-4 mb-5">
        <div className="flex items-center gap-2">
          <Button
            size="icon"
            variant="outline"
            aria-label="Período anterior"
            onClick={() => setDate(shiftAgenda(date, mode, -1))}
          >
            <ChevronLeft />
          </Button>
          <Button variant="outline" onClick={() => setDate(new Date())}>
            Hoje
          </Button>
          <Button
            size="icon"
            variant="outline"
            aria-label="Próximo período"
            onClick={() => setDate(shiftAgenda(date, mode, 1))}
          >
            <ChevronRight />
          </Button>
          <Input
            type="date"
            aria-label="Data da agenda"
            className="w-40"
            value={dateKey}
            onChange={(e) => {
              if (e.target.value) setDate(new Date(`${e.target.value}T12:00:00`));
            }}
          />
        </div>
        <div className="flex items-center gap-1" role="group" aria-label="Visualização da agenda">
          {(
            [
              ["day", "Dia"],
              ["week", "Semana"],
              ["month", "Mês"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              variant={mode === value ? "default" : "outline"}
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      <h2 className="font-semibold capitalize mb-5">{heading}</h2>
      {mode === "day" ? (
        appointments.length ? (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {[...new Set(appointments.map((a) => a.professional_id))].map((p) => (
              <section key={p} className="min-w-0">
                <h3 className="text-sm font-semibold border-b pb-3 mb-3">
                  {appointments.find((a) => a.professional_id === p)?.professional_name}
                </h3>
                <div className="grid gap-3">
                  {appointments.filter((a) => a.professional_id === p).map((a) => visitButton(a))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <Empty
            icon={CalendarDays}
            title="Nenhuma visita neste dia"
            text="Não há visitas para a data e os filtros selecionados."
          />
        )
      ) : mode === "week" ? (
        <div className="overflow-x-auto pb-3">
          <div className="grid grid-cols-7 min-w-[1050px]">
            {days.map((day) => (
              <section key={day.toISOString()} className="min-w-0 border-l first:border-l-0 px-2">
                <div className="flex items-center justify-between gap-1 border-b pb-3 mb-3">
                  <div>
                    <h3 className="capitalize text-xs text-muted-foreground">
                      {format(day, "EEE", { locale: ptBR })}
                    </h3>
                    <div className="font-semibold">{format(day, "dd/MM")}</div>
                  </div>
                  {branch.write && branch.active && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Nova visita em ${format(day, "dd/MM")}`}
                      onClick={() => newVisit(format(day, "yyyy-MM-dd"))}
                    >
                      <Plus size={14} />
                    </Button>
                  )}
                </div>
                <div className="grid gap-2">
                  {dayAppointments(day).map((a) => visitButton(a))}
                  {!dayAppointments(day).length && (
                    <span className="text-xs text-muted-foreground">Sem visitas</span>
                  )}
                </div>
              </section>
            ))}
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div className="grid grid-cols-7 min-w-[700px] border-t border-l">
            {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => (
              <div
                key={d}
                className="border-r border-b py-3 text-center text-xs font-medium text-muted-foreground"
              >
                {d}
              </div>
            ))}
            {Array.from({ length: (startOfMonth(date).getDay() + 6) % 7 }, (_, i) => (
              <div key={`blank-${i}`} className="border-r border-b bg-muted/30" />
            ))}
            {days.map((day) => (
              <section key={day.toISOString()} className="border-r border-b p-2 min-h-36 min-w-0">
                <div className="flex justify-between items-center mb-2">
                  <span className="font-semibold text-sm">{format(day, "d")}</span>
                  {branch.write && branch.active && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-6"
                      aria-label={`Nova visita em ${format(day, "dd/MM")}`}
                      onClick={() => newVisit(format(day, "yyyy-MM-dd"))}
                    >
                      <Plus size={12} />
                    </Button>
                  )}
                </div>
                <div className="grid gap-1">
                  {dayAppointments(day).map((a) => visitButton(a, true))}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}
      {editor && (
        <AppointmentEditor
          tenant={tenant}
          data={data}
          visit={editor.visit}
          date={editor.date}
          close={() => setEditor(null)}
          done={() => {
            setEditor(null);
            setNotice("Visita salva com sucesso.");
          }}
        />
      )}
      {detail && (
        <VisitDetails
          key={detail.id}
          visit={detail}
          tenant={tenant}
          canWrite={branch.write}
          branchName={branch.name}
          close={() => setDetail(null)}
          edit={() => {
            setDetail(null);
            setEditor({ visit: detail, date: detail.starts_at.slice(0, 10) });
          }}
          done={() => {
            setDetail(null);
            setNotice("Situação da visita atualizada.");
          }}
        />
      )}
      {hours && <BranchHoursEditor tenant={tenant} data={data} close={() => setHours(false)} />}
    </>
  );
}
function VisitDetails({
  visit,
  tenant,
  canWrite,
  branchName,
  close,
  edit,
  done,
}: {
  visit: Appointment;
  tenant: string;
  canWrite: boolean;
  branchName: string;
  close: () => void;
  edit: () => void;
  done: () => void;
}) {
  const [status, setStatus] = useState(visit.status),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [cancel, setCancel] = useState(false);
  const change = useServerFn(changeAppointmentStatus),
    qc = useQueryClient();
  async function save(next: string) {
    setBusy(true);
    setError("");
    const chosen = appointmentStatuses.find((s) => s === next);
    if (!chosen) {
      setBusy(false);
      return;
    }
    try {
      await change({ data: { tenant_id: tenant, id: visit.id, status: chosen } });
      await qc.invalidateQueries({ queryKey: ["agenda", tenant] });
      done();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível atualizar.");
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{visit.client_name}</DialogTitle>
          <DialogDescription>
            {visit.service_name} · {visit.professional_name}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 text-sm">
          <div className="flex gap-2">
            <Clock size={16} className="text-muted-foreground" />
            <span>
              {format(new Date(visit.starts_at), "dd/MM/yyyy")} · {visit.starts_at.slice(11, 16)}–
              {visit.ends_at.slice(11, 16)}
            </span>
          </div>
          <div className="flex gap-2">
            <MapPin size={16} className="text-muted-foreground" />
            <span>
              {branchName}
              {visit.room ? ` · ${visit.room}` : ""}
            </span>
          </div>
          <span className="font-semibold">
            {money(visit.price)} · {visit.duration_minutes} min
          </span>
          <span>{statusLabels[visit.status as keyof typeof statusLabels]}</span>
          {visit.notes && (
            <p className="whitespace-pre-wrap break-words border-t pt-3">{visit.notes}</p>
          )}
          {visit.series_id && (
            <SeriesSummary tenant={tenant} seriesId={visit.series_id} index={visit.series_index} />
          )}
          <VisitProducts
            tenant={tenant}
            visitId={visit.id}
            branchId={visit.branch_id}
            canWrite={canWrite}
            cancelled={visit.status === "cancelled"}
          />
        </div>
        {canWrite && (
          <>
            <div className="flex items-end gap-2">
              <label className="form-label flex-1">
                Situação
                <select
                  aria-label="Atualizar situação"
                  className="form-select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  {appointmentStatuses.map((s) => (
                    <option key={s} value={s}>
                      {statusLabels[s]}
                    </option>
                  ))}
                </select>
              </label>
              <Button disabled={busy || status === visit.status} onClick={() => save(status)}>
                Salvar situação
              </Button>
            </div>
            <div className="flex flex-wrap gap-2 border-t pt-4">
              <Button variant="outline" disabled={busy} onClick={edit}>
                <Pencil />
                Editar
              </Button>
              {visit.status === "booked" && (
                <Button disabled={busy} onClick={() => save("confirmed")}>
                  <Check />
                  Confirmar
                </Button>
              )}
              {visit.status !== "cancelled" && (
                <Button variant="destructive" disabled={busy} onClick={() => setCancel(true)}>
                  <X />
                  Cancelar visita
                </Button>
              )}
            </div>
            {cancel && (
              <div className="border border-destructive/30 rounded-md p-3 text-sm">
                <p>
                  Cancelar esta visita? O horário ficará disponível e o registro será preservado.
                </p>
                <div className="flex justify-end gap-2 mt-3">
                  <Button variant="outline" disabled={busy} onClick={() => setCancel(false)}>
                    Voltar
                  </Button>
                  <Button variant="destructive" disabled={busy} onClick={() => save("cancelled")}>
                    Confirmar cancelamento
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
        {error && (
          <div role="alert" className="text-sm text-destructive">
            {error}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
