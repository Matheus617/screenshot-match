import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { WorkspaceShell, workspaceOptions } from "@/components/central/workspace";
import { pageHead } from "@/lib/central.schemas";

const topics = [
  { title: "Primeiros passos", items: ["Cadastre a unidade e seus horários de funcionamento em Unidades.", "Cadastre serviços com duração e preço, e os profissionais com horários por unidade.", "Convide a equipe em Equipe e permissões; cada pessoa recebe o próprio acesso.", "O roteiro de primeiros passos na visão geral mostra o que ainda falta."] },
  { title: "Agenda", items: ["A duração é calculada pelo serviço; o sistema impede conflitos de profissional e sala.", "Cancelados e faltas liberam o horário.", "Agendamentos recorrentes mostram os conflitos antes de salvar e você pode ajustar as datas."] },
  { title: "Equipe e permissões", items: ["Cada pessoa vê apenas os módulos e unidades permitidos.", "Permissões podem ser ajustadas por módulo, ação e unidade.", "Suspender um membro bloqueia o acesso imediatamente; entradas e saídas ficam registradas."] },
  { title: "Privacidade e LGPD", items: ["Cadastre os termos da sua empresa; o texto é de responsabilidade da empresa.", "Ao alterar um termo, é criada uma nova versão e os aceites antigos continuam ligados ao texto aceito.", "Registros de aceite e revogação não podem ser editados nem apagados."] },
  { title: "Prontuários", items: ["Ninguém tem acesso clínico automático, nem o proprietário; a autorização é explícita.", "Respostas de anamnese são versionadas; correções criam nova versão.", "Documentos (PDF, JPG, PNG até 15 MB) ficam privados e abrem por link temporário."] },
  { title: "Financeiro e comissões", items: ["Lançamentos podem ser baixados, editados e exportados; todas as alterações ficam no histórico.", "Comissões consideram apenas atendimentos concluídos, com o percentual vigente no agendamento."] },
  { title: "Exportações", items: ["As listas exportam em CSV compatível com Excel, respeitando os filtros aplicados e o seu acesso."] },
];

export const Route = createFileRoute("/_authenticated/ajuda")({
  head: () => pageHead("Ajuda", "Guia rápido do Sistema Central."),
  loader: ({ context }) => context.queryClient.ensureQueryData(workspaceOptions),
  component: Help,
});

function Help() {
  const { data: w } = useSuspenseQuery(workspaceOptions);
  return (
    <WorkspaceShell workspace={w} section="Ajuda">
      <div className="page-heading">
        <div>
          <h1>Ajuda</h1>
          <p>Guia rápido de como o sistema funciona.</p>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        {topics.map((t) => (
          <details key={t.title} className="rounded-lg border bg-card p-4 open:shadow-xs">
            <summary className="font-semibold cursor-pointer">{t.title}</summary>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground list-disc pl-5">
              {t.items.map((i) => <li key={i}>{i}</li>)}
            </ul>
          </details>
        ))}
      </div>
    </WorkspaceShell>
  );
}
