import type { Metadata } from "next";

import { LegalPage, type LegalSection } from "@/components/marketing/legal-page";

export const metadata: Metadata = {
  title: "Política de privacidade",
  description: "Como o LPS Agenda usa dados pessoais e como exercer seus direitos.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/privacidade" },
};

const sections: LegalSection[] = [
  {
    id: "controlador",
    title: "Controlador e contato",
    paragraphs: [
      "Lucas Pereira dos Santos Santana é o controlador responsável pela operação do LPS Agenda (lpsagenda.com.br), em Salvador, Bahia, Brasil. Para exercer seus direitos ou tirar dúvidas, use os canais e a página de contato no fim deste aviso."
    ]
  },
  {
    id: "dados",
    title: "1. Dados e finalidades",
    paragraphs: [
      "Tratamos dados de identificação e contato, dados de perfil, cookies de sessão, registros de segurança e informações necessárias ao suporte, à gestão da relação comercial e aos pagamentos. As barbearias também usam a plataforma para organizar equipe, clientes, serviços, agenda e mídias.",
      "A plataforma usa cookies necessários para manter a sessão e a barbearia selecionada. O navegador guarda a preferência de tema. O LPS Agenda não exibe anúncios do Google AdSense nem usa cookies publicitários nesta versão."
    ]
  },
  {
    id: "papeis",
    title: "2. Quem decide sobre os dados",
    paragraphs: [
      "Ao administrar contas, suporte, cobranças e segurança da plataforma, a operação do LPS Agenda define as finalidades desse tratamento. Para agenda e cadastro de clientes administrados pela barbearia, a barbearia decide as finalidades e o LPS Agenda processa os dados sob suas instruções legítimas.",
      "Para operações necessárias à conta gratuita ou a uma reserva que você solicita, aplicam-se a execução do serviço e os procedimentos preliminares solicitados por você, conforme o art. 7º, V, da LGPD. Obrigações legais e o exercício regular de direitos podem exigir o tratamento de dados específicos. As barbearias devem definir a base legal adequada para os dados que elas próprias inserem."
    ]
  },
  {
    id: "fornecedores",
    title: "3. Fornecedores e transferências",
    paragraphs: [
      "A Cloudflare entrega e protege o site em sua rede global, inclusive nos Estados Unidos. O Turnstile usa sinais como endereço IP e informações do navegador para prevenir abuso. O Supabase hospeda contas, dados da agenda e arquivos no leste dos Estados Unidos. O Resend envia confirmações e instruções de recuperação solicitadas. Ele armazena mensagens e registros de entrega nos Estados Unidos e informa retenção de 30 dias para mensagens e logs no plano atual.",
      "O Gmail e o WhatsApp processam os atendimentos iniciados pelos respectivos canais e podem usar infraestrutura fora do Brasil. O Search Console acompanha a presença do domínio na Pesquisa Google sem instalar código de rastreamento nas páginas. A Vercel permanece como contingência. O Asaas está associado a contratos anteriores, com as integrações automáticas do novo fluxo desativadas.",
      "Quando a transferência for necessária para executar um serviço ou atender um pedido pré-contratual em que você seja parte, o mecanismo previsto é o art. 33, IX, combinado com o art. 7º, V, da LGPD, limitado aos dados necessários. Essa hipótese não se estende automaticamente a publicidade, dados inseridos sobre terceiros sem solicitação deles ou usos independentes dos fornecedores. As salvaguardas desses fluxos ainda estão em verificação para a abertura geral."
    ]
  },
  {
    id: "seguranca",
    title: "4. Segurança e incidentes",
    paragraphs: [
      "A plataforma aplica controles de acesso por perfil, isolamento de dados entre barbearias e autenticação multifator em operações financeiras protegidas. Os backups operacionais são cifrados e têm a integridade verificada. Em incidente, a equipe deve conter o problema, preservar evidências, avaliar o impacto e cumprir os deveres de informação aplicáveis, em coordenação com a barbearia quando ela atuar como controladora."
    ]
  },
  {
    id: "retencao",
    title: "5. Retenção proposta",
    paragraphs: [
      "Conta, perfil, cadastros de clientes e histórico de agendamentos podem ser mantidos durante o uso ou a contratação e por até 90 dias após o encerramento definitivo, respeitando as instruções legítimas da barbearia. Fotos e logos podem ser mantidos por até 30 dias após a exclusão definitiva.",
      "Atendimento e auditoria de segurança podem ser mantidos por até 12 meses, conforme a necessidade. Logs de diagnóstico podem ser mantidos por até 30 dias. Os registros legais de acesso seguem o prazo de seis meses quando aplicável.",
      "Registros fiscais e financeiros seguem os prazos legais. Cinco anos é uma referência preliminar para revisão contábil e jurídica. A proposta de retenção dos backups cifrados é de até 90 dias, sujeita à política operacional. Dados sintéticos devem ser excluídos após a homologação.",
      "Os prazos estão em revisão. Obrigações de conservação e pedidos válidos devem ser respeitados, inclusive após restaurações de backup."
    ]
  },
  {
    id: "direitos",
    title: "6. Direitos do titular e exportação",
    paragraphs: [
      "Você pode solicitar confirmação de tratamento, acesso, correção, informações sobre compartilhamento, portabilidade, oposição e exclusão, conforme a legislação. Use o canal abaixo. Podemos verificar a identidade e encaminhar pedidos relativos a tratamentos sob responsabilidade da barbearia.",
      "Antes do encerramento definitivo, use o canal de privacidade para apresentar pedidos de acesso ou exportação. O tratamento da solicitação depende da verificação de identidade e dos direitos e deveres aplicáveis."
    ]
  },
  {
    id: "contato",
    title: "7. Revisão e contato",
    paragraphs: [
      "Recebemos solicitações pelos canais oficiais abaixo. E-mails de confirmação e recuperação usam endereço exclusivo de envio. Você também pode peticionar à ANPD nos termos da LGPD se o pedido apresentado ao controlador não for solucionado."
    ]
  }
];

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Política de privacidade"
      intro="Como o LPS Agenda e as barbearias usam dados para manter contas, agendamentos e a segurança da operação."
      updatedAt="5 de dezembro de 2026"
      sections={sections}
      privacyContact
      draft={false}
    />
  );
}
