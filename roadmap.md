# Sistema Central — desenvolvimento por etapas

- [x] Base: Cloud, perfis, login, recuperação, isolamento de empresas, regras de permissão e auditoria.
- [x] Painel inicial: cadastro/edição de empresas, módulos por empresa, contratos configuráveis, convites e administrador provisionado.
- [x] Passo 1 solicitado: convites de funcionários, cargos, suspensão, permissões individuais por módulo/ação/unidade e auditoria de entrada/saída; fluxo verificado com contas temporárias. Proprietário real já entrou e definiu a senha, conforme confirmação do usuário.
- [x] Pacotes comerciais configuráveis no painel central (preenchem valores e módulos ao cadastrar empresa).
- [x] Etapa 2: clientes, profissionais, serviços, unidades, agenda e exportações reais.
  - [x] Continuação solicitada: cadastros de unidades, profissionais com horários por unidade e catálogo de serviços; criação, edição, filtros e persistência verificados com conta temporária, incluindo telas no celular.
  - [x] Continuação solicitada: agenda diária/semanal/mensal, filtros por profissional/sala/unidade, agendamento e edição, confirmação/cancelamento e estados de atendimento, duração automática, horários de funcionamento e prevenção de conflitos; fluxo verificado com conta temporária no computador e celular.
  - [x] Exportações em CSV de clientes, agenda (período exibido), unidades, profissionais e serviços, respeitando os filtros e o acesso de cada pessoa.
- [x] Etapa 3: produtos, comissões, recorrência e animais.
  - [x] Produtos por unidade, venda de produtos na visita e comissões por profissional (serviços + produtos de visitas concluídas).
  - [x] Agendamentos recorrentes (semanal, quinzenal, mensal) com verificação prévia de conflitos, revisão de horários e resumo da série.
  - [x] Cadastro de animais e tutores (módulo contratável), histórico de atendimentos e agendamento pelo cadastro do animal.
- [ ] Etapa 4: financeiro, prontuários, anamnese e documentos privados.
  - [x] Financeiro: indicadores por período, lançamentos (baixa, edição, exclusão, busca, filtros, histórico), contas/clientes/fornecedores e exportação CSV.
  - [x] Prontuários com acesso clínico explícito, modelos de anamnese, respostas versionadas, relatórios de sessão e documentos/exames privados; fluxo verificado com conta temporária.
  - [x] Termos de consentimento (LGPD) versionados por empresa e registro imutável de aceite/revogação por cliente.
  - [ ] Complementos clínicos: pacientes animais, correções históricas de relatórios e exportação clínica autorizada.
- [ ] Etapa 5: ajuda, onboarding, identidade individual e preparação das integrações futuras.
  - [x] Logotipo da empresa, roteiro de primeiros passos (dados reais) e página de ajuda.
  - [ ] Integração com o robô de WhatsApp: aguarda definição da API/ferramenta existente (não inventar).

A entrega inicial prioriza a primeira etapa; os módulos seguintes não devem ser apresentados como concluídos.
