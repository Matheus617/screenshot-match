import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Repeat } from "lucide-react";
import { getSeriesSummary } from "@/lib/agenda.functions";
import { recurrenceLabels, recurrenceFrequencies } from "@/lib/agenda.schemas";

export function SeriesSummary({
  tenant,
  seriesId,
  index,
}: {
  tenant: string;
  seriesId: string;
  index: number | null;
}) {
  const load = useServerFn(getSeriesSummary);
  const { data } = useQuery({
    queryKey: ["agenda", tenant, "series", seriesId],
    queryFn: () => load({ data: { tenant_id: tenant, series_id: seriesId } }),
  });
  if (!data) return null;
  const freq = recurrenceFrequencies.find((f) => f === data.frequency);
  return (
    <section className="border-t pt-3 grid gap-2 text-sm" aria-label="Recorrência">
      <div className="flex gap-2 items-center font-semibold">
        <Repeat size={16} className="text-muted-foreground" />
        {freq ? recurrenceLabels[freq] : "Recorrente"} · sessão {index ?? "—"} de {data.sessions}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          ["Realizadas", data.completed],
          ["Futuras", data.future],
          ["Canceladas", data.cancelled],
          ["Restantes", data.remaining],
        ].map(([label, value]) => (
          <div key={label} className="rounded-md bg-muted p-2">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="font-semibold">{value}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
