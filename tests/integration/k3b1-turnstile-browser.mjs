import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const app = "http://127.0.0.1:59934";
const turnstile = "https://challenges.cloudflare.com";
const { C2_QA_PLAYWRIGHT, C2_QA_CHROME } = process.env;
assert.ok(C2_QA_PLAYWRIGHT && C2_QA_CHROME);
const { chromium } = await import(pathToFileURL(C2_QA_PLAYWRIGHT).href);
const server = spawn(process.execPath, [
  resolve("node_modules/next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", "59934",
], {
  env: {
    ...process.env,
    NEXT_PUBLIC_APP_URL: app,
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:59901",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "qa-placeholder",
    SUPABASE_SERVICE_ROLE_KEY: "",
    LPS_AUTH_TURNSTILE_SITE_KEY: "1x" + "0".repeat(20) + "AA",
    CSP_ENFORCE: "true",
    ADSENSE_ENABLED: "false",
    NEXT_TELEMETRY_DISABLED: "1",
  },
  stdio: "ignore",
  windowsHide: true,
});

let browser;
try {
  let health;
  for (let attempt = 0; attempt < 25; attempt++) {
    assert.equal(server.exitCode, null);
    health = await fetch(app + "/contato", { signal: AbortSignal.timeout(2000) }).catch(() => undefined);
    if (health?.ok) break;
    await pause(400);
  }
  assert.ok(health?.ok);
  assert.match(health.headers.get("content-security-policy"), /frame-src 'none'/);
  browser = await chromium.launch({ executablePath: C2_QA_CHROME });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(app + "/contato");
  assert.match(await page.getByRole("link", { name: /WhatsApp comercial/ }).getAttribute("href"), /^https:\/\/wa\.me\/\d+$/);
  assert.match(await page.getByRole("link", { name: /E-mail de suporte/ }).getAttribute("href"), /^mailto:[^@]+@[^@]+$/);
  for (const path of ["/termos", "/privacidade"]) {
    await page.goto(app + path);
    assert.match(await page.locator('meta[name="robots"]').getAttribute("content"), /noindex/);
    assert.equal(await page.locator('a[href^="mailto:"]').count(), 1);
  }
  console.log("PASS browser links and robots directives without sending messages");

  await page.goto(app + "/contato");
  await page.getByRole("link", { name: "Entrar", exact: true }).first().click();
  await page.locator('html[data-lps-auth-turnstile="on"]').waitFor({ timeout: 10_000 });
  assert.equal(page.url(), app + "/login");
  console.log("PASS navigation from unframed document reloads with auth CSP");

  for (const path of ["/login", "/cadastro", "/recuperar-senha"]) {
    const result = await page.goto(app + path);
    const csp = (await result.allHeaders())["content-security-policy"];
    assert.ok(csp.includes("frame-src " + turnstile));
    for (let attempt = 0; attempt < 40 && !page.frames().some(frame => frame.url().startsWith(turnstile + "/")); attempt++) {
      await pause(400);
    }
    assert.ok(page.frames().some(frame => frame.url().startsWith(turnstile + "/")), "Cloudflare frame did not navigate");
    await page.waitForFunction(() => {
      const token = document.querySelector('input[name="cf-turnstile-response"]')?.value;
      return Boolean(token && !document.querySelector("form button[type=submit]")?.disabled);
    }, undefined, { timeout: 20_000 });
    assert.equal(await page.locator('script[src^="' + turnstile + '"]').evaluate(script => script.nonce),
      csp.match(/'nonce-([^']+)'/)?.[1]);
    console.log("PASS Cloudflare test widget and strict CSP " + path);
  }

  const blocked = await browser.newPage({ serviceWorkers: "block" });
  await blocked.route(turnstile + "/**", route => route.abort());
  await blocked.goto(app + "/recuperar-senha");
  await blocked.getByRole("status").filter({ hasText: /verificação de segurança está indisponível/ }).waitFor();
  assert.ok(await blocked.getByRole("button", { name: /Enviar link de recuperação/ }).isDisabled());
  console.log("PASS frontend blocks at widget script outage");
} finally {
  try {
    await browser?.close();
  } finally {
    server.kill();
  }
}
