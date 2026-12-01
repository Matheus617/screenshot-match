import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Trash2 } from "lucide-react";
import { addVisitProduct, getVisitProducts, removeVisitProduct } from "@/lib/products.functions";
import { commissionValue } from "@/lib/products.schemas";
import { money } from "@/lib/central.schemas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function VisitProducts({
  tenant,
  visitId,
  branchId,
  canWrite,
  cancelled,
}: {
  tenant: string;
  visitId: string;
  branchId: string;
  canWrite: boolean;
  cancelled: boolean;
}) {
  const load = useServerFn(getVisitProducts);
  const add = useServerFn(addVisitProduct);
  const remove = useServerFn(removeVisitProduct);
  const qc = useQueryClient();
  const key = ["visit-products", tenant, visitId];
  const { data } = useQuery({
    queryKey: key,
    queryFn: () =>
      load({ data: { tenant_id: tenant, appointment_id: visitId, branch_id: branchId } }),
  });
  const [product, setProduct] = useState("");
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!data || (!data.enabled && !data.sold.length)) return null;
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await fn();
      await Promise.all([
        qc.invalidateQueries({ queryKey: key }),
        qc.invalidateQueries({ queryKey: ["commissions", tenant] }),
      ]);
      setProduct("");
      setQty(1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível atualizar os produtos.");
    } finally {
      setBusy(false);
    }
  }
  const editable = canWrite && data.enabled && !cancelled;
  return (
    <section className="border-t pt-3 grid gap-2 text-sm" aria-label="Produtos vendidos">
      <h3 className="font-semibold">Produtos vendidos</h3>
      {data.sold.length ? (
        <table className="w-full text-left">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="font-medium">Produto</th>
              <th className="font-medium">Valor</th>
              <th className="font-medium">Comissão</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data.sold.map((s) => (
              <tr key={s.id}>
                <td className="py-1">
                  {s.quantity > 1 ? `${s.quantity}× ` : ""}
                  {s.product_name}
                </td>
                <td>{money(Number(s.unit_price) * s.quantity)}</td>
                <td>{money(commissionValue(s.unit_price, s.quantity, s.commission_percent))}</td>
                <td className="text-right">
                  {editable && (
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Remover ${s.product_name}`}
                      disabled={busy}
                      onClick={() => run(() => remove({ data: { tenant_id: tenant, id: s.id } }))}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-muted-foreground">Nenhum produto registrado nesta visita.</p>
      )}
      {editable && data.available.length > 0 && (
        <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_auto] gap-2 items-center">
          <select
            aria-label="Produto"
            className="form-select min-w-0"
            value={product}
            onChange={(e) => setProduct(e.target.value)}
          >
            <option value="">Selecione um produto</option>
            {data.available.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {money(p.price)}
              </option>
            ))}
          </select>
          <Input
            aria-label="Quantidade"
            type="number"
            min={1}
            max={999}
            value={qty}
            onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={!product || busy}
            onClick={() =>
              run(() =>
                add({
                  data: {
                    tenant_id: tenant,
                    appointment_id: visitId,
                    product_id: product,
                    quantity: qty,
                  },
                }),
              )
            }
          >
            <Plus />
            Adicionar
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
