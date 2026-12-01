import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
  Users,
  Mail,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Brand } from "./brand";
import { supabase } from "@/integrations/supabase/client";

export function AuthForm() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  async function continueToWorkspace() {
    const token = new URLSearchParams(window.location.search).get("inviteToken");
    if (token) await navigate({ to: "/invite", search: { token } });
    else await navigate({ to: "/dashboard" });
  }
  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user) void continueToWorkspace();
    });
  }, []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (forgot) {
        const result = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (result.error) throw result.error;
        setSent(true);
      } else {
        const result = await supabase.auth.signInWithPassword({ email, password });
        if (result.error) throw result.error;
        await continueToWorkspace();
      }
    } catch {
      setError(
        forgot
          ? "Não foi possível enviar o link. Tente novamente."
          : "E-mail ou senha incorretos. Verifique seus dados e tente novamente.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-layout">
      <section className="auth-brand">
        <Brand />
        <div className="auth-story">
          <div className="eyebrow text-sidebar-muted">Uma operação. Todas as possibilidades.</div>
          <h1>
            Sistema Central
            <br />
            Multiempresa
          </h1>
          <p>O ponto de encontro entre sua gestão, suas equipes e seus clientes.</p>
          <div className="auth-pattern" aria-hidden="true">
            <span>
              <Building2 size={26} />
            </span>
            <span>
              <LayersIcon />
            </span>
            <span>
              <Users size={26} />
            </span>
            <span>
              <CalendarDays size={26} />
            </span>
            <span>
              <ShieldCheck size={26} />
            </span>
            <span>
              <LockKeyhole size={26} />
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-sidebar-muted">
            <ShieldCheck size={16} /> Ambientes independentes. Gestão conectada.
          </div>
        </div>
        <div className="auth-footer text-xs text-sidebar-muted">
          © {new Date().getFullYear()} Sistema Central Multiempresa
        </div>
      </section>
      <section className="auth-main">
        <div className="auth-form">
          <div className="eyebrow text-primary mb-5">Bem-vindo ao seu espaço</div>
          <h2>{forgot ? "Recuperar acesso" : "Acesse sua conta"}</h2>
          <p className="text-muted-foreground leading-relaxed mb-8">
            {forgot
              ? "Enviaremos um link seguro para redefinir sua senha."
              : "Entre com seu e-mail e senha para continuar."}
          </p>
          {sent ? (
            <div className="bg-success-soft text-success rounded-lg p-6">
              <CheckCircle2 className="mb-3" />
              <h3 className="font-semibold">Confira seu e-mail</h3>
              <p className="text-sm mt-2">
                Se houver uma conta cadastrada, você receberá o link de recuperação.
              </p>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-5">
              <label className="form-label">
                E-mail
                <Input
                  type="email"
                  autoComplete="email"
                  placeholder="seu@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </label>
              {!forgot && (
                <label className="form-label">
                  <span className="flex justify-between items-center">
                    Senha
                    <Button
                      type="button"
                      variant="link"
                      className="h-auto p-0 text-xs"
                      onClick={() => {
                        setForgot(true);
                        setError("");
                      }}
                    >
                      Esqueceu sua senha?
                    </Button>
                  </span>
                  <div className="relative">
                    <Input
                      type={show ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Digite sua senha"
                      className="pr-12"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-1 top-1"
                      title={show ? "Ocultar senha" : "Mostrar senha"}
                      aria-label={show ? "Ocultar senha" : "Mostrar senha"}
                      onClick={() => setShow(!show)}
                    >
                      {show ? <EyeOff /> : <Eye />}
                    </Button>
                  </div>
                </label>
              )}
              {error && (
                <p role="alert" className="text-destructive text-xs leading-relaxed">
                  {error}
                </p>
              )}
              <Button type="submit" className="w-full h-11 mt-2" disabled={busy}>
                {busy ? "Aguarde…" : forgot ? "Enviar link de recuperação" : "Entrar no sistema"}
                {forgot ? <Mail /> : <ArrowRight />}
              </Button>
            </form>
          )}
          {forgot && (
            <Button
              variant="link"
              className="w-full mt-5"
              onClick={() => {
                setForgot(false);
                setSent(false);
                setError("");
              }}
            >
              Voltar para o acesso
            </Button>
          )}
          <div className="mt-8 pt-6 border-t text-center text-xs text-muted-foreground leading-relaxed">
            Acesso exclusivo para empresas e usuários convidados.
            <br />
            Precisa de acesso? Fale com o responsável da sua empresa.
          </div>
          <div className="auth-security">
            <LockKeyhole size={13} /> Seus dados em um ambiente protegido
          </div>
          <div className="text-center mt-8">
            <Button asChild variant="link" className="text-xs text-muted-foreground">
              <Link to="/sobre">Conheça o Sistema Central</Link>
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}
function LayersIcon() {
  return <Building2 size={28} />;
}
