import type { Metadata } from "next";

import {
  LegalPage,
  type LegalSection,
} from "@/components/marketing/legal-page";

export const metadata: Metadata = {
  title: "Privacidade",
  description:
    "Como o LPS Agenda trata dados de conta e de barbearia, com segurança e isolamento entre barbearias.",
};

const sections: LegalSection[] = [
  {
    id: "escopo",
    title: "1. Escopo desta política",
    paragraphs: [
      "Esta política descreve o tratamento de dados no LPS Agenda, produto da LPS Solutions. Ela cobre a landing page, a autenticação, o onboarding, o painel administrativo, o agendamento público e a ficha informativa da barbearia.",
      "A página da Barbearia Aurora é uma demonstração estática com dados fictícios. Nenhum dado pessoal é coletado nela.",
    ],
  },
  {
    id: "dados",
    title: "2. Quais dados são tratados",
    paragraphs: [
      "Quando a autenticação está configurada, o Supabase Auth processa e-mail, senha (armazenada pelo provedor como hash) e metadados necessários à sessão. O perfil da aplicação pode conter nome, e-mail, telefone e avatar.",
      "Para operar uma barbearia, o sistema pode armazenar nome, identificador público, descrição, telefone, endereço, fuso horário e status da barbearia. O painel também organiza equipe, serviços, clientes e agendamentos, com isolamento por barbearia.",
    ],
    bullets: [
      "Dados de conta: e-mail, nome, telefone e avatar.",
      "Dados da barbearia: identificação, contato, endereço e fuso.",
      "Dados operacionais: equipe, serviços, clientes, agenda e financeiro, quando utilizados.",
      "Dados técnicos: cookies de sessão e registro da barbearia ativa.",
    ],
  },
  {
    id: "finalidades",
    title: "3. Para que os dados são usados",
    paragraphs: [
      "Os dados são usados para autenticar o usuário, criar e manter o vínculo com a barbearia, executar a operação contratada, aplicar permissões e manter a segurança da plataforma.",
      "O botão comercial abre o WhatsApp com uma mensagem sobre o plano. O texto sugerido contém apenas informações públicas do produto. Cabe a você decidir se deseja enviá-lo e quais informações compartilhar na conversa.",
    ],
  },
  {
    id: "bases",
    title: "4. Bases legais e transparência",
    paragraphs: [
      "O tratamento observa os princípios da Lei Geral de Proteção de Dados (LGPD), incluindo finalidade, necessidade, transparência e segurança. As bases legais variam conforme o contexto: execução de contrato para a conta e a operação, cumprimento de obrigação legal e legítimo interesse para segurança, sempre com avaliação de impacto.",
      "A LPS Solutions decide sobre o tratamento necessário para gerir contas, prestar suporte, proteger a plataforma e administrar sua relação comercial. Para os dados de clientes usados pela barbearia na gestão de sua agenda, a barbearia decide as finalidades e a LPS Solutions trata os dados sob suas instruções.",
    ],
  },
  {
    id: "compartilhamento",
    title: "5. Compartilhamento e operadores",
    paragraphs: [
      "A plataforma utiliza o Supabase como provedor de banco de dados e autenticação. O acesso é feito por chaves públicas no navegador e chaves restritas ao servidor para operações administrativas.",
      "Nenhum dado é vendido. O compartilhamento com terceiros se limita a operadores necessários à prestação do serviço e a hipóteses legais. Contratos legados podem utilizar o Asaas para processar e conciliar cobranças.",
    ],
  },
  {
    id: "cookies",
    title: "6. Cookies, sessão e publicidade",
    paragraphs: [
      "O sistema usa cookies para manter a sessão autenticada e lembrar a barbearia ativa no painel. Esses cookies são necessários para o funcionamento da área restrita e não são usados para publicidade.",
      "A preferência de tema claro ou escuro é armazenada localmente no navegador. A demonstração pública não depende de cookies de autenticação.",
      "A integração com Google AdSense está preparada, mas desativada: nesta versão, nenhuma tag publicitária é inserida e nenhuma requisição de anúncio é iniciada. O formulário de reserva e as áreas privadas não fazem parte do posicionamento planejado.",
      "Se a publicidade vier a ser ativada após as revisões e aprovações necessárias, o Google e seus parceiros poderão receber o endereço IP, identificadores do navegador, a URL e o conteúdo público da ficha para selecionar, entregar e medir anúncios, conforme as escolhas registradas por uma CMP certificada e as configurações de privacidade aplicáveis. Nome, telefone, e-mail, dados de clientes, reservas e histórico de uso do LPS Agenda não serão enviados para criar públicos de anúncios.",
      "A CMP, os fornecedores, as finalidades, os prazos e os mecanismos de alteração ou retirada do consentimento deverão estar identificados aqui antes de qualquer ativação. Ainda não há CMP integrada nem coleta de consentimento publicitário nesta versão.",
    ],
  },
  {
    id: "seguranca",
    title: "7. Segurança e isolamento",
    paragraphs: [
      "Todas as tabelas operacionais têm Row Level Security habilitada. O banco verifica o vínculo ativo do usuário antes de liberar leitura ou escrita. Os acessos administrativos usam permissões controladas pelo servidor. Operações financeiras protegidas exigem uma sessão com segundo fator verificado e permissão financeira ativa.",
      "Chaves de serviço e segredos de gateway permanecem apenas no servidor. A aplicação não envia a chave service role nem o token de webhook ao navegador.",
    ],
  },
  {
    id: "retencao",
    title: "8. Retenção e exclusão",
    paragraphs: [
      "Dados de conta e da barbearia são mantidos enquanto o vínculo existir e enquanto forem necessários à operação ou a obrigações legais. Registros de auditoria podem ser preservados para segurança e rastreabilidade.",
      "O atendimento a pedidos de exclusão exige verificação da identidade e análise das obrigações de retenção. Quando houver cópia de segurança, a remoção segue seu ciclo de expiração e o pedido deve ser respeitado caso seja necessário restaurar dados.",
    ],
  },
  {
    id: "direitos",
    title: "9. Direitos do titular",
    paragraphs: [
      "Nos termos da LGPD, o titular pode solicitar confirmação de tratamento, acesso, correção, anonimização, bloqueio, eliminação, portabilidade e informações sobre compartilhamento, além de opor-se a tratamentos específicos.",
      "Como o cadastro e a edição pelo painel ainda não estão completos, algumas solicitações exigirão atendimento assistido. A LPS Solutions responderá pelos canais oficiais após a publicação da operação comercial.",
    ],
  },
  {
    id: "demonstracao",
    title: "10. Dados da demonstração",
    paragraphs: [
      "A Barbearia Aurora, seus profissionais, serviços, preços, endereço, telefone, avaliações e números exibidos são fictícios. Não correspondem a uma pessoa, negócio ou cliente real.",
      "A demonstração não grava dados, não cria agendamentos e não executa integrações externas.",
    ],
  },
  {
    id: "alteracoes",
    title: "11. Alterações e contato",
    paragraphs: [
      "Esta política será revisada antes da operação comercial e sempre que houver mudança relevante de produto, fornecedor ou tratamento de dados. A data de atualização será exibida no topo da página.",
      "Os canais oficiais de privacidade da LPS Solutions serão publicados junto com a operação comercial.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Política de privacidade"
      intro="Como o LPS Agenda trata dados de conta e de barbearia com isolamento entre barbearias e segurança no banco de dados."
      updatedAt="22 de novembro de 2026"
      sections={sections}
    />
  );
}
