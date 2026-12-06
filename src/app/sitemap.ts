import type { MetadataRoute } from "next";
import { publicMarketingOrigin } from "@/lib/env/server";

export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = publicMarketingOrigin();
  if (!origin) return [];

  const home = process.env.LPS_INSTITUTIONAL_PUBLIC === "true" ? "/inicio" : "/";
  return [home, "/contato"].map((path) => ({ url: new URL(path, origin).href }));
}
