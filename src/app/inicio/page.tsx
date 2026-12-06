import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { MarketingHome } from "@/features/marketing/marketing-home";
import { generateMetadata as marketingMetadata } from "../page";

export function generateMetadata(): Metadata {
  const metadata = marketingMetadata();
  return {
    ...metadata,
    alternates: { canonical: "/inicio" },
    openGraph: { ...metadata.openGraph, url: "/inicio" },
  };
}

export default function InstitutionalHome() {
  if (process.env.LPS_INSTITUTIONAL_PUBLIC !== "true") notFound();

  return <MarketingHome trialAvailable={false} institutional />;
}
