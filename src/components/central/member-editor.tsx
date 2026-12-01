import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { updateTeamMember } from "@/lib/team.functions";
import { roles } from "@/lib/central.schemas";
import type { TeamData } from "@/lib/team-options";

type Permission = {
  module_key: string;
  action: "read" | "write" | "manage";
  branch_id: string | null;
  allowed: boolean;
};
const actions = [
  { key: "read", name: "Consultar" },
  { key: "write", name: "Cadastrar / editar" },
  { key: "manage", name: "Gerenciar" },
] as const;
export function MemberEditor({
  member,
  data,
  tenant,
  close,
  saved,
}: {
  member: TeamData["members"][number];
  data: TeamData;
  tenant: string;
  close: () => void;
  saved: () => void;
}) {
  const save = useServerFn(updateTeamMember);
  const [role, setRole] = useState<"admin" | "receptionist" | "professional" | "finance">(
    member.role === "admin" || member.role === "receptionist" || member.role === "finance"
      ? member.role
      : "professional",
  );
  const [active, setActive] = useState(member.active);
  const [scope, setScope] = useState("");
  const [permissions, setPermissions] = useState<Permission[]>(
    data.permissions
      .filter(
        (p) =>
          p.user_id === member.user_id && data.modules.some((m) => m.module_key === p.module_key),
      )
      .map((p) => ({
        module_key: p.module_key,
        action: p.action as Permission["action"],
        branch_id: p.branch_id,
        allowed: p.allowed,
      })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function change(module_key: string, action: Permission["action"], mode: string) {
    const branch_id = scope || null;
    setPermissions((previous) => [
      ...previous.filter(
        (p) => !(p.module_key === module_key && p.action === action && p.branch_id === branch_id),
      ),
      ...(mode === "default" ? [] : [{ module_key, action, branch_id, allowed: mode === "allow" }]),
    ]);
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await save({
        data: { tenant_id: tenant, user_id: member.user_id, role, active, permissions },
      });
      saved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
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
      <DialogContent className="sm:max-w-[760px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar funcionário</DialogTitle>
          <DialogDescription>
            {member.person?.display_name || member.person?.email || "Funcionário"}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="form-label">
              Cargo
              <select
                className="form-select"
                value={role}
                onChange={(e) => {
                  const value = e.target.value;
                  if (
                    value === "admin" ||
                    value === "receptionist" ||
                    value === "professional" ||
                    value === "finance"
                  )
                    setRole(value);
                }}
              >
                {Object.entries(roles)
                  .filter(([k]) => k !== "owner")
                  .map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
              </select>
            </label>
            <label className="flex gap-3 items-center text-sm mt-5">
              <input
                type="checkbox"
                className="accent-primary size-4"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
              />
              Acesso ativo
            </label>
          </div>
          <div className="border-t pt-4">
            <h3 className="font-semibold mb-4">Permissões individuais</h3>
            <label className="form-label mb-4">
              Abrangência
              <select
                className="form-select"
                value={scope}
                onChange={(e) => setScope(e.target.value)}
              >
                <option value="">Todas as unidades</option>
                {data.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            {data.modules.length ? (
              <div className="space-y-4">
                {data.modules.map((m) => (
                  <fieldset className="border-b pb-4" key={m.module_key}>
                    <legend className="font-medium text-sm mb-2">
                      {m.modules?.name ?? m.module_key}
                    </legend>
                    <div className="grid sm:grid-cols-3 gap-3">
                      {actions.map((a) => {
                        const p = permissions.find(
                          (p) =>
                            p.module_key === m.module_key &&
                            p.action === a.key &&
                            p.branch_id === (scope || null),
                        );
                        return (
                          <label key={a.key} className="form-label">
                            {a.name}
                            <select
                              aria-label={`${m.modules?.name ?? m.module_key}: ${a.name}`}
                              className="form-select"
                              value={p ? (p.allowed ? "allow" : "deny") : "default"}
                              onChange={(e) => change(m.module_key, a.key, e.target.value)}
                            >
                              <option value="default">
                                {scope ? "Herdar da empresa" : "Padrão do cargo"}
                              </option>
                              <option value="allow">Permitir</option>
                              <option value="deny">Bloquear</option>
                            </select>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Nenhum módulo contratado.</p>
            )}
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" disabled={busy} onClick={close}>
              Cancelar
            </Button>
            <Button type="submit" disabled={busy}>
              <Save />
              {busy ? "Salvando…" : "Salvar funcionário"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
