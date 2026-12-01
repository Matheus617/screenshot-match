import { useState, type FormEvent, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { saveBranch, saveService, saveProfessional } from "@/lib/catalog.functions";
import {
  branchSchema,
  serviceSchema,
  professionalSchema,
  weekdays,
  type CatalogKind,
} from "@/lib/catalog.schemas";
import type { CatalogData } from "@/lib/catalog-options";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-2 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}
export function CatalogEditor({
  kind,
  tenant,
  data,
  id,
  close,
  done,
}: {
  kind: CatalogKind;
  tenant: string;
  data: CatalogData;
  id: string | null;
  close: () => void;
  done: () => void;
}) {
  const branch = data.branches.find((b) => b.id === id);
  const person = data.professionals.find((p) => p.id === id);
  const service = data.services.find((s) => s.id === id);
  const row = kind === "branches" ? branch : kind === "professionals" ? person : service;
  const [schedules, setSchedules] = useState(
    data.schedules
      .filter((s) => s.professional_id === id)
      .map((s) => ({
        branch_id: s.branch_id,
        weekday: s.weekday,
        starts_at: s.starts_at.slice(0, 5),
        ends_at: s.ends_at.slice(0, 5),
      })),
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saveB = useServerFn(saveBranch),
    saveS = useServerFn(saveService),
    saveP = useServerFn(saveProfessional);
  const qc = useQueryClient();
  const available = data.branches.filter(
    (b) => b.active && data.access.some((a) => a.branch_id === b.id && a.write && a.read),
  );
  const initialBranch = person?.branch_id ?? service?.branch_id ?? available[0]?.id ?? "";
  const singular = { branches: "unidade", professionals: "profissional", services: "serviço" }[
    kind
  ];
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "");
    const base = {
      ...(id ? { id } : {}),
      tenant_id: tenant,
      name: text("name"),
      active: form.get("active") === "on",
    };
    try {
      if (kind === "branches")
        await saveB({
          data: branchSchema.parse({
            ...base,
            identifier: text("identifier"),
            address: text("address"),
            phone: text("phone"),
            responsible_name: text("responsible_name"),
            opening_hours: text("opening_hours"),
            notes: text("notes"),
          }),
        });
      else if (kind === "services")
        await saveS({
          data: serviceSchema.parse({
            ...base,
            branch_id: text("branch_id"),
            specialty: text("specialty"),
            duration_minutes: text("duration_minutes"),
            price: text("price"),
            commission_percent: text("commission_percent"),
            description: text("description"),
          }),
        });
      else
        await saveP({
          data: professionalSchema.parse({
            ...base,
            branch_id: text("branch_id"),
            phone: text("phone"),
            email: text("email"),
            specialty: text("specialty"),
            default_room: text("default_room"),
            average_minutes: text("average_minutes"),
            notes: text("notes"),
            schedules,
          }),
        });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["catalog", tenant] }),
        qc.invalidateQueries({ queryKey: ["workspace"] }),
        qc.invalidateQueries({ queryKey: ["team", tenant] }),
      ]);
      done();
    } catch (e) {
      setError(
        e instanceof Error && !e.message.startsWith("[")
          ? e.message
          : "Confira os campos obrigatórios e os horários informados.",
      );
    } finally {
      setBusy(false);
    }
  }
  const unitSelect = (name: string, initial: string) => (
    <select
      name={name}
      aria-label={kind === "professionals" ? "Unidade principal" : "Unidade"}
      required
      defaultValue={initial}
      className="form-select"
    >
      <option value="" disabled>
        Selecione
      </option>
      {available.map((b) => (
        <option key={b.id} value={b.id}>
          {b.name}
        </option>
      ))}
    </select>
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {id ? "Editar" : kind === "branches" ? "Nova" : "Novo"} {singular}
          </DialogTitle>
          <DialogDescription>
            {row?.name ??
              {
                branches: "Dados da unidade",
                professionals: "Dados e disponibilidade",
                services: "Dados do serviço",
              }[kind]}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-5">
          <Field label="Nome">
            <Input name="name" required minLength={2} defaultValue={row?.name} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            {kind !== "branches" && (
              <Field label={kind === "professionals" ? "Unidade principal" : "Unidade"}>
                {unitSelect("branch_id", initialBranch)}
              </Field>
            )}
            {kind !== "branches" && (
              <Field label="Especialidade">
                <Input name="specialty" defaultValue={person?.specialty ?? service?.specialty} />
              </Field>
            )}
            {kind === "branches" && (
              <>
                <Field label="Identificador">
                  <Input name="identifier" defaultValue={branch?.identifier} />
                </Field>
                <Field label="Responsável">
                  <Input name="responsible_name" defaultValue={branch?.responsible_name} />
                </Field>
              </>
            )}
            {kind !== "services" && (
              <Field label="Telefone">
                <Input name="phone" type="tel" defaultValue={person?.phone ?? branch?.phone} />
              </Field>
            )}
            {kind === "professionals" && (
              <>
                <Field label="E-mail">
                  <Input name="email" type="email" defaultValue={person?.email} />
                </Field>
                <Field label="Sala padrão">
                  <Input name="default_room" defaultValue={person?.default_room} />
                </Field>
                <Field label="Duração média (min)">
                  <Input
                    name="average_minutes"
                    type="number"
                    min={1}
                    step={1}
                    required
                    defaultValue={person?.average_minutes ?? 30}
                  />
                </Field>
              </>
            )}
            {kind === "services" && (
              <>
                <Field label="Duração (min)">
                  <Input
                    name="duration_minutes"
                    type="number"
                    required
                    min={1}
                    step={1}
                    defaultValue={service?.duration_minutes ?? 30}
                  />
                </Field>
                <Field label="Valor (R$)">
                  <Input
                    name="price"
                    type="number"
                    required
                    min={0}
                    step="0.01"
                    defaultValue={service?.price ?? 0}
                  />
                </Field>
                <Field label="Comissão (%)">
                  <Input
                    name="commission_percent"
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    required
                    defaultValue={service?.commission_percent ?? 0}
                  />
                </Field>
              </>
            )}
          </div>
          {kind === "branches" && (
            <>
              <Field label="Endereço">
                <Input name="address" defaultValue={branch?.address} />
              </Field>
              <Field label="Horários de funcionamento">
                <Input name="opening_hours" defaultValue={branch?.opening_hours} />
              </Field>
            </>
          )}
          {kind === "professionals" && (
            <section className="border-t pt-4 grid gap-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-semibold text-sm">Horários de atendimento</h3>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!available.length}
                  onClick={() =>
                    setSchedules([
                      ...schedules,
                      {
                        branch_id: available[0]?.id ?? "",
                        weekday: 1,
                        starts_at: "09:00",
                        ends_at: "18:00",
                      },
                    ])
                  }
                >
                  <Plus />
                  Adicionar
                </Button>
              </div>
              {schedules.map((s, i) => (
                <div
                  key={i}
                  className="grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_125px_125px_36px] gap-2 items-end border-b pb-3"
                >
                  <Field label="Unidade">
                    <select
                      aria-label={`Unidade do horário ${i + 1}`}
                      className="form-select"
                      value={s.branch_id}
                      onChange={(e) =>
                        setSchedules(
                          schedules.map((v, j) =>
                            j === i ? { ...v, branch_id: e.target.value } : v,
                          ),
                        )
                      }
                    >
                      {available.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Dia">
                    <select
                      aria-label={`Dia do horário ${i + 1}`}
                      className="form-select"
                      value={s.weekday}
                      onChange={(e) =>
                        setSchedules(
                          schedules.map((v, j) =>
                            j === i ? { ...v, weekday: Number(e.target.value) } : v,
                          ),
                        )
                      }
                    >
                      {weekdays.map((d, j) => (
                        <option key={d} value={j}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Início">
                    <Input
                      aria-label={`Início do horário ${i + 1}`}
                      type="time"
                      required
                      value={s.starts_at}
                      onChange={(e) =>
                        setSchedules(
                          schedules.map((v, j) =>
                            j === i ? { ...v, starts_at: e.target.value } : v,
                          ),
                        )
                      }
                    />
                  </Field>
                  <Field label="Fim">
                    <Input
                      aria-label={`Fim do horário ${i + 1}`}
                      type="time"
                      required
                      value={s.ends_at}
                      onChange={(e) =>
                        setSchedules(
                          schedules.map((v, j) =>
                            j === i ? { ...v, ends_at: e.target.value } : v,
                          ),
                        )
                      }
                    />
                  </Field>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remover horário ${i + 1}`}
                    title="Remover horário"
                    onClick={() => setSchedules(schedules.filter((_, j) => j !== i))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
            </section>
          )}
          <Field label={kind === "services" ? "Descrição" : "Observações"}>
            <textarea
              className="min-h-20 rounded-md border border-input bg-background p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              name={kind === "services" ? "description" : "notes"}
              defaultValue={service?.description ?? person?.notes ?? branch?.notes}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked={row?.active ?? true} />
            {kind === "professionals"
              ? "Profissional ativo"
              : kind === "services"
                ? "Serviço ativo"
                : "Unidade ativa"}
          </label>
          {error && (
            <div
              className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
              role="alert"
            >
              {error}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={close}>
              Cancelar
            </Button>
            <Button disabled={busy}>{busy ? "Salvando…" : `Salvar ${singular}`}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
