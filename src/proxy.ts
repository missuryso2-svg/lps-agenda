import { NextResponse, type NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";
import { contentSecurityPolicy } from "@/lib/security/csp";
import { authTurnstilePath, turnstileSiteKey } from "@/features/auth/turnstile-config";

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const challengeEnabled = Boolean(turnstileSiteKey() && authTurnstilePath(request.nextUrl.pathname));
  const policy = contentSecurityPolicy(nonce, process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NODE_ENV === "development",
    challengeEnabled);
  request.headers.set("x-lps-auth-turnstile", challengeEnabled ? "on" : "off");
  // Forwarded to the renderer, also when Auth refresh recreates the response.
  request.headers.set("x-nonce", nonce);
  request.headers.set("Content-Security-Policy", policy);
  request.headers.delete("Content-Security-Policy-Report-Only");
  const institutionalPage = process.env.LPS_INSTITUTIONAL_PUBLIC === "true" &&
    ["/inicio", "/contato", "/privacidade"].includes(request.nextUrl.pathname);
  const response = institutionalPage
    ? NextResponse.next({ request })
    : await updateSession(request);
  const enforce = process.env.CSP_ENFORCE === "true";
  // Next mirrors response headers back to the renderer. The baseline is set in
  // next.config, so it cannot replace the full nonce-bearing request policy.
  // OpenNext applies next.config headers after the proxy. The Worker entry
  // promotes the generated policy only after the adapter returns its response.
  if (enforce && process.env.LPS_WORKERS_CSP_FINALIZE !== "true") response.headers.set("Content-Security-Policy", policy);
  else response.headers.set("Content-Security-Policy-Report-Only", policy);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico)$).*)",
  ],
};
