import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { redeemInvitation } from "@/lib/central.functions";
import { pageHead } from "@/lib/central.schemas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ShieldCheck } from "lucide-react";
export const Route = createFileRoute("/invite")({
  validateSearch: (s: Record<string, unknown>) => ({
    token: typeof s["token"] === "string" ? s["token"] : "",
  }),
  head: () =>
    pageHead("Ativar convite", "Ative seu acesso individual à empresa que convidou você."),
  component: Invite,
});
function Invite() {
  const { token } = Route.useSearch();
  const navigate = useNavigate();
  const redeem = useServerFn(redeemInvitation);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user)
        throw new Error(
          "Abra o convite recebido por e-mail, ou entre com a conta que recebeu o convite e retorne a este link.",
        );
      if (password) {
        const update = await supabase.auth.updateUser({ password });
        if (update.error)
          throw new Error("Não foi possível definir a senha. Solicite um novo convite.");
      }
      await redeem({ data: { token } });
      await navigate({ to: "/dashboard" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível ativar seu acesso.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <section className="max-w-md w-full bg-card border rounded-lg p-8">
        <ShieldCheck className="text-primary mb-5" />
        <h1 className="text-2xl font-semibold">Seu espaço está pronto</h1>
        <p className="mt-3 text-muted-foreground leading-relaxed">
          Confirme o convite para acessar a empresa que convidou você.
        </p>
        <form onSubmit={submit} className="space-y-5 mt-6">
          <label className="form-label">
            Nova senha (somente no primeiro acesso)
            <Input
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={busy || !token}>
            {busy ? "Ativando…" : "Ativar meu acesso"}
          </Button>
          <Button asChild variant="link" className="w-full">
            <Link to="/auth" search={{ inviteToken: token }}>
              Já tenho uma conta
            </Link>
          </Button>
        </form>
      </section>
    </main>
  );
}
