import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { weekdays } from "@/lib/catalog.schemas";
import { hoursSchema } from "@/lib/agenda.schemas";
import { saveBranchHours } from "@/lib/agenda.functions";
import type { AgendaData } from "@/lib/agenda-options";
export function BranchHoursEditor({
  tenant,
  data,
  close,
}: {
  tenant: string;
  data: AgendaData;
  close: () => void;
}) {
  const [hours, setHours] = useState(
    data.hours.map((h) => ({
      weekday: h.weekday,
      starts_at: h.starts_at.slice(0, 5),
      ends_at: h.ends_at.slice(0, 5),
    })),
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const save = useServerFn(saveBranchHours),
    qc = useQueryClient();
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Funcionamento da unidade</DialogTitle>
          <DialogDescription>{data.branch?.name}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!data.branch) return;
            setBusy(true);
            setError("");
            try {
              await save({
                data: hoursSchema.parse({ tenant_id: tenant, branch_id: data.branch.id, hours }),
              });
              await qc.invalidateQueries({ queryKey: ["agenda", tenant] });
              close();
            } catch (e) {
              setError(
                e instanceof Error && !e.message.startsWith("[")
                  ? e.message
                  : "Confira os horários de início e término.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {hours.map((h, i) => (
            <div key={i} className="grid grid-cols-2 gap-3 border-b pb-3">
              <label className="form-label col-span-2">
                Dia
                <select
                  aria-label={`Dia de funcionamento ${i + 1}`}
                  className="form-select"
                  value={h.weekday}
                  onChange={(e) =>
                    setHours(
                      hours.map((v, j) =>
                        j === i ? { ...v, weekday: Number(e.target.value) } : v,
                      ),
                    )
                  }
                >
                  {weekdays.map((day, n) => (
                    <option key={day} value={n}>
                      {day}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-label">
                Abertura
                <Input
                  aria-label={`Abertura ${i + 1}`}
                  type="time"
                  required
                  value={h.starts_at}
                  onChange={(e) =>
                    setHours(
                      hours.map((v, j) => (j === i ? { ...v, starts_at: e.target.value } : v)),
                    )
                  }
                />
              </label>
              <label className="form-label">
                Fechamento
                <Input
                  aria-label={`Fechamento ${i + 1}`}
                  type="time"
                  required
                  value={h.ends_at}
                  onChange={(e) =>
                    setHours(hours.map((v, j) => (j === i ? { ...v, ends_at: e.target.value } : v)))
                  }
                />
              </label>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                title="Remover intervalo"
                aria-label={`Remover intervalo ${i + 1}`}
                onClick={() => setHours(hours.filter((_, j) => j !== i))}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              setHours([...hours, { weekday: 1, starts_at: "09:00", ends_at: "18:00" }])
            }
          >
            <Plus />
            Adicionar intervalo
          </Button>
          {error && (
            <div role="alert" className="text-sm text-destructive">
              {error}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={close}>
              Cancelar
            </Button>
            <Button disabled={busy}>{busy ? "Salvando…" : "Salvar funcionamento"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
