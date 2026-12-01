import { createFileRoute, Link } from "@tanstack/react-router";
import { pageHead } from "@/lib/central.schemas";
import { Brand } from "@/components/central/brand";
import { Button } from "@/components/ui/button";
import { Building2, CalendarDays, ShieldCheck, Users } from "lucide-react";
export const Route = createFileRoute("/sobre")({
  head: () =>
    pageHead(
      "Gestão multiempresa",
      "Gestão operacional centralizada para salões, barbearias e clínicas veterinárias.",
      false,
    ),
  component: () => (
    <main className="min-h-screen bg-card">
      <header className="max-w-6xl mx-auto p-7 flex justify-between items-center">
        <Brand compact />
        <Button asChild variant="outline">
          <Link to="/auth">Acessar sistema</Link>
        </Button>
      </header>
      <section className="max-w-6xl mx-auto px-7 py-16">
        <div className="eyebrow text-primary mb-5">Gestão operacional conectada</div>
        <h1 className="text-4xl font-semibold max-w-2xl leading-tight">
          Sistema Central Multiempresa
        </h1>
        <p className="text-muted-foreground text-lg leading-relaxed max-w-2xl mt-6">
          Uma plataforma modular para conectar empresas, equipes e clientes, com ambientes
          independentes e administração centralizada.
        </p>
        <Button asChild className="mt-8">
          <a href="mailto:vmatheuseduardo@gmail.com?subject=Demonstração%20do%20Sistema%20Central">
            Solicitar demonstração
          </a>
        </Button>
      </section>
      <section className="border-y bg-background">
        <div className="max-w-6xl mx-auto grid md:grid-cols-4 gap-10 p-7 py-12">
          {[
            [
              Building2,
              "Empresas independentes",
              "Dados e configurações próprios para cada empresa.",
            ],
            [Users, "Acessos individuais", "Permissões específicas para cada pessoa da equipe."],
            [
              CalendarDays,
              "Operação modular",
              "Clientes, agenda e serviços organizados por contratação.",
            ],
            [
              ShieldCheck,
              "Segurança por padrão",
              "Controle de acesso e rastreabilidade das alterações.",
            ],
          ].map(([Icon, title, text]) => {
            const I = Icon as typeof Building2;
            return (
              <article key={String(title)}>
                <I className="text-primary mb-5" />
                <h2 className="font-semibold mb-3">{String(title)}</h2>
                <p className="text-muted-foreground text-sm leading-relaxed">{String(text)}</p>
              </article>
            );
          })}
        </div>
      </section>
      <section className="max-w-6xl mx-auto px-7 py-12">
        <h2 className="text-2xl font-semibold">Preparado para diferentes segmentos</h2>
        <p className="text-muted-foreground mt-5">
          Salões de beleza · Barbearias · Estúdios de beleza · Clínicas veterinárias · Negócios pet
        </p>
      </section>
    </main>
  ),
});
