import type { Metadata } from "next";
import { connection } from "next/server";
import { automaticTrialAvailable } from "@/features/premium-trial/queries";
import { MarketingHome } from "@/features/marketing/marketing-home";
import { publicMarketingOrigin } from "@/lib/env/server";

const title = "Agenda online e gestão para barbearias";
const description =
  "Organize horários, profissionais e clientes. Conheça os planos Básico, Profissional e Premium do LPS Agenda e consulte as condições com a LPS Solutions.";
const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "LPS Agenda",
    url: "/",
    title: `${title} · LPS Agenda`,
    description,
    images: [
      {
        url: "/images/barbearia.webp",
        width: 1536,
        height: 1024,
        alt: "Barbeiro atendendo um cliente na barbearia",
      },
    ],
  },
};

export function generateMetadata(): Metadata {
  return publicMarketingOrigin()
    ? { ...metadata, robots: { index: true, follow: true } }
    : metadata;
}

export default async function HomePage() {
  await connection();
  return <MarketingHome trialAvailable={await automaticTrialAvailable()} />;
}
