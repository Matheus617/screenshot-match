import { createFileRoute } from "@tanstack/react-router";
import { AuthForm } from "@/components/central/auth-form";
import { pageHead } from "@/lib/central.schemas";
export const Route = createFileRoute("/")({
  head: () => pageHead("Acesso", "Acesse seu ambiente seguro de gestão multiempresa."),
  component: AuthForm,
});
