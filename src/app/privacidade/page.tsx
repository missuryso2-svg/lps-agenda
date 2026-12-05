import type { Metadata } from "next";

import { LegalPage, type LegalSection } from "@/components/marketing/legal-page";

export const metadata: Metadata = {
  title: "Política de privacidade",
  description: "Rascunho da Política de Privacidade do LPS Agenda.",
  robots: { index: false, follow: false },
};

const sections: LegalSection[] = [
  {
    id: "dados",
    title: "1. Dados e finalidades",
    paragraphs: [
      "Tratamos dados de identificação e contato, dados de perfil, cookies de sessão, registros de segurança e informações necessárias ao suporte, à gestão da relação comercial e aos pagamentos. As barbearias também usam a plataforma para organizar equipe, clientes, serviços, agenda e mídias.",
      "A plataforma usa cookies de sessão e da barbearia ativa. O navegador armazena a preferência de tema. O AdSense está desativado."
    ]
  },
  {
    id: "papeis",
    title: "2. Quem decide sobre os dados",
    paragraphs: [
      "Ao administrar contas, suporte, cobranças e segurança da plataforma, a operação do LPS Agenda define as finalidades desse tratamento. Para agenda e cadastro de clientes administrados pela barbearia, a barbearia decide as finalidades e o LPS Agenda processa os dados sob suas instruções legítimas.",
      "A base legal depende da finalidade. Entre as hipóteses a verificar estão execução de contrato, obrigação legal e legítimo interesse, sujeito à avaliação correspondente. A identificação jurídica e a revisão das bases legais ainda integram a preparação comercial."
    ]
  },
  {
    id: "fornecedores",
    title: "3. Fornecedores e transferências",
    paragraphs: [
      "Cloudflare opera a infraestrutura de entrega e proteção. O Supabase fornece banco de dados, autenticação e armazenamento. O Resend envia e-mails transacionais. Conversas iniciadas pelo WhatsApp ou pelo e-mail de suporte envolvem os respectivos provedores. Contratos legados podem envolver Asaas para cobrança e conciliação. A Vercel permanece como infraestrutura legada de contingência, sujeita a homologação.",
      "Parte do processamento pode ocorrer fora do Brasil. Antes da publicação comercial, devem ser confirmados os países, os operadores e suboperadores, os contratos e os mecanismos de transferência aplicáveis."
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
      "Recebemos solicitações de privacidade e de titulares de dados pelos canais oficiais de atendimento. E-mails transacionais usam um endereço exclusivo de envio. A versão comercial depende da revisão dos prazos de retenção, dos procedimentos para atender os titulares e da identificação jurídica da operação."
    ]
  }
];

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Política de privacidade"
      intro="Como o LPS Agenda e as barbearias usam dados para manter contas, agendamentos e a segurança da operação."
      updatedAt="4 de dezembro de 2026"
      sections={sections}
      privacyContact
    />
  );
}
