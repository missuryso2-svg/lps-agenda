import type { MetadataRoute } from "next";
import { publicMarketingOrigin } from "@/lib/env/server";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const origin = publicMarketingOrigin();
  if (!origin) return { rules: { userAgent: "*", disallow: "/" } };

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin/", "/api/", "/auth/", "/dashboard/", "/onboarding"],
    },
    sitemap: new URL("/sitemap.xml", origin).href,
  };
}
