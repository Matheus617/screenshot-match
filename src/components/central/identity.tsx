import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Building2, CheckCircle2, Circle, ImageUp, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { getOnboarding, getTenantIdentity, setTenantLogo } from "@/lib/identity.functions";

export const identityOptions = (tenant_id: string) =>
  queryOptions({ queryKey: ["identity", tenant_id], queryFn: () => getTenantIdentity({ data: { tenant_id } }), staleTime: 30 * 60_000 });
export const onboardingOptions = (tenant_id: string) =>
  queryOptions({ queryKey: ["onboarding", tenant_id], queryFn: () => getOnboarding({ data: { tenant_id } }) });

export function TenantLogo({ tenantId, className = "size-9" }: { tenantId?: string | undefined; className?: string }) {
  const q = useQuery({ ...identityOptions(tenantId ?? ""), enabled: !!tenantId });
  const url = q.data?.logoUrl;
  return (
    <div className={`hidden sm:grid place-items-center bg-muted rounded-md overflow-hidden shrink-0 ${className}`}>
      {url ? <img src={url} alt="Logotipo da empresa" className="size-full object-contain" /> : <Building2 size={18} className="text-muted-foreground" />}
    </div>
  );
}

const MAX = 2 * 1024 * 1024;
export const logoProblem = (f: { type: string; size: number }) =>
  !["image/png", "image/jpeg", "image/webp"].includes(f.type) ? "Use uma imagem PNG, JPG ou WEBP." : f.size > MAX ? "A imagem deve ter até 2 MB." : "";

export function LogoSettings({ tenantId, name }: { tenantId: string; name: string }) {
  const q = useQuery(identityOptions(tenantId));
  const set = useServerFn(setTenantLogo);
  const qc = useQueryClient();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ["identity", tenantId] }), qc.invalidateQueries({ queryKey: ["onboarding", tenantId] })]);
  async function upload(file: File) {
    const problem = logoProblem(file);
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    try {
      const ext = file.type.split("/")[1] === "jpeg" ? "jpg" : file.type.split("/")[1];
      const path = `${tenantId}/logo-${Date.now()}.${ext}`;
      const up = await supabase.storage.from("tenant-logos").upload(path, file, { contentType: file.type });
      if (up.error) throw new Error("Não foi possível enviar a imagem.");
      await set({ data: { tenant_id: tenantId, path } });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível enviar a imagem.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="py-5 border-b">
      <h2 className="font-semibold text-lg">Identidade da empresa</h2>
      <p className="text-sm text-muted-foreground mt-1">O logotipo aparece no topo do sistema para toda a equipe de {name}.</p>
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <div className="grid place-items-center size-20 rounded-lg border bg-muted overflow-hidden">
          {q.data?.logoUrl ? <img src={q.data.logoUrl} alt="Logotipo atual" className="size-full object-contain" /> : <Building2 className="text-muted-foreground" />}
        </div>
        <label className="inline-flex">
          <span className="sr-only">Escolher logotipo</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
          <span className="inline-flex items-center gap-2 h-9 px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium cursor-pointer">
            <ImageUp className="size-4" />{busy ? "Enviando…" : "Enviar logotipo"}
          </span>
        </label>
        {q.data?.logoUrl && (
          <Button variant="outline" disabled={busy} onClick={async () => { await set({ data: { tenant_id: tenantId, path: null } }); await refresh(); }}>
            <Trash2 />Remover
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground mt-3">PNG, JPG ou WEBP, até 2 MB.</p>
      {error && <p role="alert" className="text-destructive text-sm mt-2">{error}</p>}
    </section>
  );
}

export function OnboardingChecklist({ tenantId }: { tenantId: string }) {
  const q = useQuery(onboardingOptions(tenantId));
  const steps = q.data;
  if (!steps) return null;
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  return (
    <section className="rounded-lg border bg-card p-5 mb-6" aria-label="Primeiros passos">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-center">
        <div className="min-w-0">
          <h2 className="font-semibold text-lg">Primeiros passos</h2>
          <p className="text-sm text-muted-foreground">Configure o essencial para começar a atender.</p>
        </div>
        <span className="text-sm font-medium text-primary shrink-0">{done} de {steps.length}</span>
      </div>
      <div className="h-2 bg-muted rounded-full mt-4 overflow-hidden">
        <div className="h-full bg-primary" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      <ul className="mt-4 grid sm:grid-cols-2 gap-2">
        {steps.map((s) => (
          <li key={s.key}>
            <Link to={s.to} className="flex items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-muted">
              {s.done ? <CheckCircle2 className="size-4 text-success shrink-0" /> : <Circle className="size-4 text-muted-foreground shrink-0" />}
              <span className={s.done ? "line-through text-muted-foreground" : ""}>{s.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
