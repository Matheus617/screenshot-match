import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/central.schemas";
import { ShieldCheck } from "lucide-react";
export const Route = createFileRoute("/reset-password")({
  head: () => pageHead("Redefinir senha", "Defina uma nova senha por um link seguro."),
  component: ResetPassword,
});
function ResetPassword() {
  const [valid, setValid] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const type = new URLSearchParams(window.location.hash.slice(1)).get("type");
    // Auth consumes the recovery/invite hash during initialization. Validate the resulting
    // session too; Auth itself refuses ordinary password changes without current_password.
    void supabase.auth.getUser().then(({ data }) => setValid(Boolean(data.user)));
    if (type === "recovery" || type === "invite") setMessage("");
  }, []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setMessage("As senhas precisam ser iguais.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setMessage("Não foi possível salvar a senha. Solicite um novo link.");
    else setDone(true);
  }
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <section className="w-full max-w-md bg-card border rounded-lg p-8">
        <ShieldCheck className="text-primary mb-5" />
        <h1 className="text-2xl font-semibold">
          {done ? "Senha atualizada" : "Defina sua nova senha"}
        </h1>
        {done ? (
          <Button asChild className="mt-6">
            <Link to="/dashboard">Continuar</Link>
          </Button>
        ) : valid ? (
          <form onSubmit={submit} className="space-y-5 mt-6">
            <label className="form-label">
              Nova senha
              <Input
                type="password"
                minLength={8}
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <label className="form-label">
              Confirmar senha
              <Input
                type="password"
                minLength={8}
                required
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </label>
            {message && (
              <p role="alert" className="text-destructive">
                {message}
              </p>
            )}
            <Button disabled={busy} type="submit" className="w-full">
              {busy ? "Salvando…" : "Salvar nova senha"}
            </Button>
          </form>
        ) : (
          <>
            <p className="text-muted-foreground mt-4 leading-relaxed">
              Abra o link de recuperação enviado ao seu e-mail. Links expirados não permitem alterar
              a senha.
            </p>
            <Button asChild variant="outline" className="mt-6">
              <Link to="/auth">Voltar ao acesso</Link>
            </Button>
          </>
        )}
      </section>
    </main>
  );
}
