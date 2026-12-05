import type { Metadata } from "next";

import { LegalPage, type LegalSection } from "@/components/marketing/legal-page";

export const metadata: Metadata = {
  title: "Termos de uso",
  description: "Rascunho dos Termos de Uso do LPS Agenda.",
  robots: { index: false, follow: false },
};

const sections: LegalSection[] = [
  {
    id: "sobre",
    title: "1. Sobre o LPS Agenda",
    paragraphs: [
      "A plataforma reúne agenda, equipe, serviços, clientes e acompanhamento de atendimentos. A identificação jurídica completa da operação será incluída na versão comercial aprovada."
    ]
  },
  {
    id: "conta",
    title: "2. Conta e uso permitido",
    paragraphs: [
      "Informe dados corretos e mantenha sua senha e seus códigos em sigilo. O acesso aos dados de uma barbearia depende de vínculo e permissões. O proprietário deve administrar os acessos de sua equipe.",
      "Use o serviço para atividades legítimas. É vedado acessar contas ou dados de terceiros sem autorização, contornar controles de segurança ou inserir conteúdo ilícito."
    ]
  },
  {
    id: "dados",
    title: "3. Dados e responsabilidade da barbearia",
    paragraphs: [
      "A barbearia define a finalidade do uso dos dados de seus clientes na agenda e responde pela licitude das informações e instruções que fornece. O LPS Agenda trata esses dados conforme as instruções legítimas da barbearia e a legislação aplicável, observada a Política de Privacidade."
    ]
  },
  {
    id: "trial",
    title: "4. Período gratuito e contratação",
    paragraphs: [
      "Quando liberada, a oferta prevê sete dias grátis no plano Premium para a primeira barbearia elegível, uma vez, com até dez profissionais ativos. Não há exigência de cartão, cobrança ou conversão automática.",
      "A contratação depende de aceitação expressa do cliente. Plano, valor, período e vencimento são informados na proposta. O pagamento por Pix é conferido manualmente antes de a cobertura ser confirmada. Contratos legados seguem suas condições aplicáveis."
    ]
  },
  {
    id: "cancelamento",
    title: "5. Cancelamento, reembolso e reativação",
    paragraphs: [
      "Solicite o cancelamento pelos canais oficiais de atendimento, sem multa de fidelidade. Em regra, o acesso permanece até o fim do período pago, e as novas cobranças cessam após o cancelamento. A reativação depende de nova contratação.",
      "Cabe restituição integral no exercício do direito de arrependimento, quando aplicável, e restituição de cobranças indevidas ou pagamentos duplicados. O período gratuito preserva os direitos legais. Os demais pedidos serão avaliados conforme as condições contratadas e a legislação aplicável."
    ]
  },
  {
    id: "encerramento",
    title: "6. Expiração e encerramento definitivo",
    paragraphs: [
      "A expiração da cobertura bloqueia novas reservas online. Agendamentos existentes e histórico permanecem acessíveis conforme permissões e prazos de retenção. O encerramento definitivo e a exclusão de conta seguem procedimentos próprios.",
      "Antes do encerramento definitivo, o responsável pode apresentar ao suporte um pedido de acesso ou exportação. A solicitação é avaliada conforme o escopo, a identidade do solicitante e os direitos de terceiros."
    ]
  },
  {
    id: "suporte",
    title: "7. Suporte e alterações",
    paragraphs: [
      "Use os canais oficiais abaixo para suporte, atendimento comercial, cancelamentos e pedidos de reembolso. Horários e prazos de atendimento aguardam confirmação. Alterações relevantes nas condições serão comunicadas conforme o contrato e a legislação."
    ]
  },
  {
    id: "demonstracao",
    title: "8. Demonstração",
    paragraphs: [
      "A Barbearia Aurora é fictícia. A demonstração não cria agendamentos e não deve ser usada para inserir dados reais."
    ]
  }
];

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Termos de uso"
      intro="Condições propostas para o uso do LPS Agenda, plataforma de agenda e gestão para barbearias."
      updatedAt="4 de dezembro de 2026"
      sections={sections}
    />
  );
}
