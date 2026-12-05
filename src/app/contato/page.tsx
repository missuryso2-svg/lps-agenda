import type { Metadata } from "next";

import { LegalPage } from "@/components/marketing/legal-page";
import { publicMarketingOrigin } from "@/lib/env/server";

export function generateMetadata(): Metadata {
  const index = Boolean(publicMarketingOrigin());
  return {
    title: "Contato",
    description: "Canais de atendimento e privacidade do LPS Agenda.",
    alternates: { canonical: "/contato" },
    robots: { index, follow: index },
  };
}

export default function ContactPage() {
  return (
    <LegalPage
      eyebrow="Atendimento"
      draft={false}
      title="Contato"
      intro="Fale com a equipe do LPS Agenda sobre o uso da plataforma ou sobre privacidade."
      updatedAt="29 de novembro de 2026"
      sections={[
        {
          id: "atendimento",
          title: "Suporte e contratação",
          paragraphs: ["Use os canais abaixo para falar com a equipe. Nunca envie senhas ou códigos de autenticação."],
        },
        {
          id: "privacidade",
          title: "Solicitações de privacidade",
          paragraphs: ["O mesmo e-mail recebe pedidos relacionados à LGPD. Informe o tipo de solicitação e a barbearia envolvida, quando aplicável."],
        },
      ]}
    />
  );
}
