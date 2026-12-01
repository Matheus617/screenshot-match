import { Suspense, useState, type FormEvent } from "react";
import {
  queryOptions,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { format } from "date-fns";
import {
  Building2,
  CalendarPlus,
  Download,
  History,
  PawPrint,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import { WorkspaceShell, workspaceOptions } from "./workspace";
import { Empty } from "./platform";
import { AppointmentEditor } from "./appointment-editor";
import { getAnimalHistory, getAnimals, saveAnimal } from "@/lib/animals.functions";
import { animalAge, animalSchema, animalSexes, sexLabels } from "@/lib/animals.schemas";
import { agendaOptions } from "@/lib/agenda-options";
import { statusLabels } from "@/lib/agenda.schemas";
import { toCsv, downloadCsv } from "@/lib/csv";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const animalsOptions = (tenant_id: string) =>
  queryOptions({
    queryKey: ["animals", tenant_id],
    queryFn: () => getAnimals({ data: { tenant_id } }),
  });
type AnimalsData = Awaited<ReturnType<typeof getAnimals>>;
type Animal = AnimalsData["animals"][number];

export function AnimalsPage() {
  const { data: w } = useSuspenseQuery(workspaceOptions);
  const memberships = w.memberships.filter((m) => m.active && m.tenants?.status === "active");
  const [selected, setSelected] = useState("");
  const tenant =
    memberships.find((m) => m.tenant_id === selected)?.tenant_id ?? memberships[0]?.tenant_id;
  return (
    <WorkspaceShell workspace={w} section="Animais">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Operação da empresa</div>
          <h1>Animais e tutores</h1>
        </div>
        {memberships.length > 1 && (
          <select
            aria-label="Empresa"
            className="form-select max-w-xs"
            value={tenant}
            onChange={(e) => setSelected(e.target.value)}
          >
            {memberships.map((m) => (
              <option key={m.tenant_id} value={m.tenant_id}>
                {m.tenants?.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {tenant ? (
        <AnimalsList key={tenant} tenant={tenant} />
      ) : (
        <Empty
          icon={Building2}
          title="Nenhuma empresa vinculada"
          text="Os animais pertencem ao ambiente de cada empresa."
        />
      )}
    </WorkspaceShell>
  );
}

function AnimalsList({ tenant }: { tenant: string }) {
  const { data } = useSuspenseQuery(animalsOptions(tenant));
  const [search, setSearch] = useState("");
  const [unit, setUnit] = useState("");
  const [status, setStatus] = useState("active");
  const [editing, setEditing] = useState<string | null | undefined>();
  const [viewing, setViewing] = useState<Animal | null>(null);
  const [scheduling, setScheduling] = useState<Animal | null>(null);
  const [notice, setNotice] = useState("");
  if (!data.allowed)
    return (
      <Empty
        icon={PawPrint}
        title="Animais indisponíveis"
        text="Este módulo não está contratado ou seu acesso não foi autorizado. Consulte o responsável pela empresa."
      />
    );
  const branchName = (id: string) =>
    data.branches.find((b) => b.id === id)?.name ?? "Unidade restrita";
  const tutor = (id: string) => data.tutors.find((t) => t.id === id);
  const branch = (id: string) => data.branches.find((b) => b.id === id);
  const q = search.toLowerCase();
  const filtered = data.animals.filter((a) => {
    const t = tutor(a.client_id);
    return (
      `${a.name} ${a.species} ${a.breed} ${t?.name ?? ""} ${t?.phone ?? ""}`
        .toLowerCase()
        .includes(q) &&
      (!unit || a.branch_id === unit) &&
      (status === "all" || a.active === (status === "active"))
    );
  });
  return (
    <>
      {notice && (
        <div role="status" className="notice mb-4">
          {notice}
        </div>
      )}
      <div className="flex justify-between items-center gap-3 mb-5">
        <span className="text-sm text-muted-foreground">
          {data.animals.length} {data.animals.length === 1 ? "animal" : "animais"}
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={!filtered.length}
            onClick={() =>
              downloadCsv(
                "animais",
                toCsv(
                  [
                    "Nome",
                    "Espécie",
                    "Raça",
                    "Sexo",
                    "Nascimento",
                    "Idade",
                    "Tutor",
                    "Telefone do tutor",
                    "Unidade",
                    "Situação",
                    "Observações",
                  ],
                  filtered.map((a) => [
                    a.name,
                    a.species,
                    a.breed,
                    sexLabels[a.sex as keyof typeof sexLabels] ?? "",
                    a.birth_date ?? "",
                    animalAge(a.birth_date, a.approximate_age),
                    tutor(a.client_id)?.name ?? "",
                    tutor(a.client_id)?.phone ?? "",
                    branchName(a.branch_id),
                    a.active ? "Ativo" : "Inativo",
                    a.notes,
                  ]),
                ),
              )
            }
          >
            <Download />
            Exportar CSV
          </Button>
          {data.branches.some((b) => b.write && b.active) && (
            <Button onClick={() => setEditing(null)}>
              <Plus />
              Novo animal
            </Button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <div className="relative flex-1 min-w-40">
          <Search className="absolute left-3 top-3 text-muted-foreground" size={16} />
          <Input
            className="pl-9"
            placeholder="Buscar por animal, raça ou tutor"
            aria-label="Buscar animal ou tutor"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="form-select w-full sm:w-auto"
          aria-label="Filtrar por unidade"
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
        >
          <option value="">Todas as unidades</option>
          {data.branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          className="form-select w-full sm:w-auto"
          aria-label="Filtrar por situação"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="all">Todas as situações</option>
          <option value="active">Ativos</option>
          <option value="inactive">Inativos</option>
        </select>
      </div>
      {filtered.length ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Animal</th>
                <th>Tutor</th>
                <th>Idade</th>
                <th>Unidade</th>
                <th>Situação</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.id}>
                  <td>
                    <div className="font-medium">{a.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {[a.species, a.breed, sexLabels[a.sex as keyof typeof sexLabels]]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </td>
                  <td>
                    <div>{tutor(a.client_id)?.name ?? "Tutor restrito"}</div>
                    <div className="text-xs text-muted-foreground">
                      {tutor(a.client_id)?.phone}
                    </div>
                  </td>
                  <td>{animalAge(a.birth_date, a.approximate_age)}</td>
                  <td>{branchName(a.branch_id)}</td>
                  <td>
                    <span className={`status ${a.active ? "active" : "inactive"}`}>
                      <span className="status-dot" />
                      {a.active ? "Ativo" : "Inativo"}
                    </span>
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Histórico de ${a.name}`}
                      onClick={() => setViewing(a)}
                    >
                      <History />
                    </Button>
                    {a.active && branch(a.branch_id)?.schedule && (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Agendar ${a.name}`}
                        onClick={() => setScheduling(a)}
                      >
                        <CalendarPlus />
                      </Button>
                    )}
                    {branch(a.branch_id)?.write && (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Editar ${a.name}`}
                        onClick={() => setEditing(a.id)}
                      >
                        <Pencil />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          icon={PawPrint}
          title="Nenhum animal encontrado"
          text="Cadastre os animais vinculando cada um ao seu tutor."
        />
      )}
      {editing !== undefined && (
        <AnimalEditor
          tenant={tenant}
          data={data}
          id={editing}
          close={() => setEditing(undefined)}
          done={() => {
            setEditing(undefined);
            setNotice("Animal salvo com sucesso.");
          }}
        />
      )}
      {viewing && (
        <AnimalHistory
          tenant={tenant}
          animal={viewing}
          tutorName={tutor(viewing.client_id)?.name ?? "Tutor restrito"}
          close={() => setViewing(null)}
        />
      )}
      {scheduling && (
        <Suspense fallback={null}>
          <ScheduleAnimal
            tenant={tenant}
            animal={scheduling}
            close={() => setScheduling(null)}
            done={() => {
              setScheduling(null);
              setNotice(`Visita de ${scheduling.name} agendada com sucesso.`);
            }}
          />
        </Suspense>
      )}
    </>
  );
}

function ScheduleAnimal({
  tenant,
  animal,
  close,
  done,
}: {
  tenant: string;
  animal: Animal;
  close: () => void;
  done: () => void;
}) {
  const today = format(new Date(), "yyyy-MM-dd");
  const tomorrow = format(new Date(Date.now() + 86_400_000), "yyyy-MM-dd");
  const { data } = useSuspenseQuery(agendaOptions(tenant, today, tomorrow, animal.branch_id));
  const qc = useQueryClient();
  return (
    <AppointmentEditor
      tenant={tenant}
      data={data}
      visit={null}
      date={today}
      preset={{ client_id: animal.client_id, animal_id: animal.id }}
      close={close}
      done={() => {
        void qc.invalidateQueries({ queryKey: ["animal-history", tenant, animal.id] });
        done();
      }}
    />
  );
}

function AnimalHistory({
  tenant,
  animal,
  tutorName,
  close,
}: {
  tenant: string;
  animal: Animal;
  tutorName: string;
  close: () => void;
}) {
  const load = useServerFn(getAnimalHistory);
  const history = useQuery({
    queryKey: ["animal-history", tenant, animal.id],
    queryFn: () => load({ data: { tenant_id: tenant, animal_id: animal.id } }),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{animal.name}</DialogTitle>
          <DialogDescription>
            {animal.species}
            {animal.breed ? ` · ${animal.breed}` : ""} · Tutor: {tutorName}
          </DialogDescription>
        </DialogHeader>
        {animal.notes && (
          <p className="text-sm whitespace-pre-wrap border-b pb-4">{animal.notes}</p>
        )}
        <h3 className="font-semibold text-sm">Histórico de atendimentos</h3>
        {history.isPending ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : history.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {history.error.message}
          </p>
        ) : history.data.length ? (
          <ul className="grid gap-2 text-sm">
            {history.data.map((h) => (
              <li
                key={h.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-b pb-2 last:border-0"
              >
                <div className="min-w-0">
                  <div className="font-medium truncate">{h.service_name}</div>
                  <div className="text-xs text-muted-foreground">
                    {format(new Date(h.starts_at.slice(0, 19)), "dd/MM/yyyy HH:mm")} ·{" "}
                    {h.professional_name}
                  </div>
                </div>
                <span className="text-xs text-muted-foreground shrink-0">
                  {statusLabels[h.status as keyof typeof statusLabels] ?? h.status}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nenhum atendimento registrado para este animal.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function AnimalEditor({
  tenant,
  data,
  id,
  close,
  done,
}: {
  tenant: string;
  data: AnimalsData;
  id: string | null;
  close: () => void;
  done: () => void;
}) {
  const row = data.animals.find((a) => a.id === id);
  const available = data.branches.filter((b) => b.write && (b.active || b.id === row?.branch_id));
  const save = useServerFn(saveAnimal);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "");
    setBusy(true);
    setError("");
    try {
      const parsed = animalSchema.safeParse({
        ...(id ? { id } : {}),
        tenant_id: tenant,
        branch_id: text("branch_id"),
        client_id: text("client_id"),
        name: text("name"),
        species: text("species"),
        breed: text("breed"),
        sex: text("sex"),
        birth_date: text("birth_date") || null,
        approximate_age: text("approximate_age"),
        notes: text("notes"),
        active: f.get("active") === "on",
      });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.path[0] === "birth_date"
          ? "A data de nascimento não pode estar no futuro."
          : "Confira os campos obrigatórios.");
        return;
      }
      await save({ data: parsed.data });
      await qc.invalidateQueries({ queryKey: ["animals", tenant] });
      await qc.invalidateQueries({ queryKey: ["agenda", tenant] });
      done();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o && !busy) close();
      }}
    >
      <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{id ? "Editar animal" : "Novo animal"}</DialogTitle>
          <DialogDescription>{row?.name ?? "Dados do animal e do tutor"}</DialogDescription>
        </DialogHeader>
        {data.tutors.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Cadastre primeiro o tutor em Clientes para depois vincular o animal.
          </p>
        ) : (
          <form onSubmit={submit} className="grid gap-4">
            <label className="form-label">
              Tutor
              <select
                name="client_id"
                aria-label="Tutor"
                required
                className="form-select"
                defaultValue={row?.client_id ?? ""}
              >
                <option value="" disabled>
                  Selecione o tutor
                </option>
                {data.tutors.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.phone}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="form-label">
                Nome do animal
                <Input name="name" required maxLength={120} defaultValue={row?.name} />
              </label>
              <label className="form-label">
                Espécie
                <Input
                  name="species"
                  required
                  maxLength={80}
                  placeholder="Ex.: cão, gato"
                  defaultValue={row?.species}
                />
              </label>
              <label className="form-label">
                Raça
                <Input name="breed" maxLength={80} defaultValue={row?.breed} />
              </label>
              <label className="form-label">
                Sexo
                <select name="sex" className="form-select" defaultValue={row?.sex ?? "unknown"}>
                  {animalSexes.map((s) => (
                    <option key={s} value={s}>
                      {sexLabels[s]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-label">
                Data de nascimento
                <Input
                  name="birth_date"
                  type="date"
                  max={format(new Date(), "yyyy-MM-dd")}
                  defaultValue={row?.birth_date ?? ""}
                />
              </label>
              <label className="form-label">
                Idade aproximada
                <Input
                  name="approximate_age"
                  maxLength={60}
                  placeholder="Se não souber a data"
                  defaultValue={row?.approximate_age}
                />
              </label>
              <label className="form-label">
                Unidade
                <select
                  name="branch_id"
                  required
                  className="form-select"
                  defaultValue={row?.branch_id ?? available[0]?.id ?? ""}
                >
                  {available.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm self-end pb-2">
                <input type="checkbox" name="active" defaultChecked={row?.active ?? true} />
                Ativo
              </label>
            </div>
            <label className="form-label">
              Observações
              <textarea
                name="notes"
                maxLength={5000}
                className="rounded-md border border-input bg-background p-3 min-h-20 text-sm"
                defaultValue={row?.notes}
              />
            </label>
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
              <Button disabled={busy}>{busy ? "Salvando…" : "Salvar animal"}</Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
