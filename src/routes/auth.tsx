import { createFileRoute } from "@tanstack/react-router";
import { AuthForm } from "@/components/central/auth-form";
import { pageHead } from "@/lib/central.schemas";
export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { inviteToken?: string } =>
    typeof s["inviteToken"] === "string" ? { inviteToken: s["inviteToken"] } : {},
  head: () => pageHead("Entrar", "Acesso individual e seguro ao Sistema Central."),
  component: AuthForm,
});
