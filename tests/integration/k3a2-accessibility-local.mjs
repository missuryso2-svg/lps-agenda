import assert from "node:assert/strict";
import { createHash, randomUUID, createHmac } from "node:crypto";
import { spawn, execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as pause } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import sharp from "sharp";

const { K3A2_QA_ROOT, C2_QA_PLAYWRIGHT, C2_QA_CHROME,
  NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY } = process.env;
assert.match(K3A2_QA_ROOT ?? "", /[\\/]lps-qa-k3a-7604190$/);
assert.equal(NEXT_PUBLIC_SUPABASE_URL, "http://127.0.0.1:59911");
const app = "http://127.0.0.1:59932";
const fallback = process.env.K3B1_NODE_FALLBACK === "1";
const manual = process.env.K3A3_MANUAL_A11Y === "1";
const side = "lps-k3a-restore-7604190";
const repo = process.cwd();
const work = process.env.K3A3_USE_CURRENT_BUILD === "1" ? repo : join(K3A2_QA_ROOT, "k3a2-a11y");
const db = "supabase_db_" + side;
assert.equal(execFileSync("docker", ["port", "supabase_kong_" + side, "8000/tcp"], { encoding: "utf8" }).trim(), "127.0.0.1:59911");

function sql(statement) {
  return execFileSync("docker", ["exec", db, "psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-U", "supabase_admin", "-d", "postgres", "-c", statement],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], windowsHide: true }).trim();
}
function data(result) {
  if (result.error) throw new Error("QA API failed", { cause: result.error });
  return result.data;
}
const cookies = actor => [...actor.jar.values()].filter(({ value }) => value).map(({ name, value }) => ({ name, value, url: app }));
const admin = createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const accounts = [], objects = [], tag = "k3a2-a11y-" + randomUUID(), tenant = randomUUID();
const output = data => console.log(JSON.stringify(data));
let browser, server, monitor, current = "preflight", granted = false, shop = false;
const traces = new Map();

async function actor(label) {
  const details = { email: tag + "-" + label + "@example.test", password: randomUUID() + "Qa!8" };
  const user = data(await admin.auth.admin.createUser({ ...details, email_confirm: true })).user;
  accounts.push(user.id);
  const jar = new Map();
  const client = createServerClient(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false },
    cookies: { getAll: () => [...jar.values()], setAll: items => items.forEach(item => jar.set(item.name, item)) },
  });
  data(await client.auth.signInWithPassword(details));
  return { user, client, jar, details };
}
function otp(secret) {
  const charset = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret.toUpperCase().replace(/=+$/, "")].map(x => charset.indexOf(x).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g).map(x => parseInt(x, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const mac = createHmac("sha1", key).update(counter).digest();
  return String((mac.readUInt32BE(mac.at(-1) & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

try {
  assert.equal(sql("select count(*) from supabase_migrations.schema_migrations"), "37");
  current = "fixtures";
  const owner = await actor("owner"), finance = await actor("finance");
  data(await admin.from("barbershops").insert({ id: tenant, name: "Barbearia sintética acessibilidade", slug: tag }));
  shop = true;
  data(await admin.from("barbershop_members").insert({ barbershop_id: tenant, user_id: owner.user.id, role: "owner" }));
  const barber = data(await admin.from("barbers").insert({ barbershop_id: tenant, name: "Profissional QA" }).select("id").single()).id;
  const service = data(await admin.from("services").insert({ barbershop_id: tenant, name: "Serviço QA", duration_minutes: 30, price_cents: 5800 }).select("id").single()).id;
  data(await admin.from("barber_services").insert({ barbershop_id: tenant, barber_id: barber, service_id: service }));
  const slot = new Date(Date.now() + 86_400_000);
  slot.setUTCHours(15, 0, 0, 0);
  const day = slot.toISOString().slice(0, 10), weekday = slot.getUTCDay();
  data(await admin.from("business_hours").insert({ barbershop_id: tenant, weekday, opens_at: "09:00", closes_at: "18:00" }));
  data(await admin.from("barber_working_hours").insert({ barbershop_id: tenant, barber_id: barber, weekday, starts_at: "09:00", ends_at: "18:00" }));
  const customer = data(await admin.from("customers").insert({ barbershop_id: tenant, full_name: "Cliente sintético QA" }).select("id").single()).id;
  data(await owner.client.from("appointments").insert({
    barbershop_id: tenant, barber_id: barber, service_id: service, customer_id: customer,
    starts_at: slot.toISOString(), ends_at: new Date(+slot + 1_800_000).toISOString(), price_cents: 5800,
    notes: "Observação sintética QA",
  }));
  const full = data(await owner.client.from("appointments").select("*").eq("barbershop_id", tenant).single());
  const list = "id, customer_id, barber_id, service_id, starts_at, ends_at, status, price_cents, notes, cancel_reason";
  const selected = data(await owner.client.from("appointments").select(list).eq("barbershop_id", tenant).single());
  const fields = Object.fromEntries(list.split(", ").map(field => [field, full[field]]));
  assert.deepEqual(selected, fields);
  const sizes = { full_row_bytes: Buffer.byteLength(JSON.stringify(full)), agenda_projection_bytes: Buffer.byteLength(JSON.stringify(selected)) };
  assert.ok(sizes.agenda_projection_bytes < sizes.full_row_bytes);
  output(sizes);
  sql("insert into private.financial_operators(user_id,level,infrastructure_identity,grant_reason) values ('" + finance.user.id + "','manager',session_user,'" + tag + "')");
  granted = true;
  const factor = data(await finance.client.auth.mfa.enroll({ factorType: "totp" }));
  data(await finance.client.auth.mfa.challengeAndVerify({ factorId: factor.id, code: otp(factor.totp.secret) }));
  assert.equal(data(await finance.client.auth.mfa.getAuthenticatorAssuranceLevel()).currentLevel, "aal2");

  current = "server";
  server = spawn(process.execPath, ["--require", resolve(repo, "tests/integration/k1c-load-trace.cjs"),
    resolve(repo, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", "59932"],
    { cwd: work, windowsHide: true, stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, NEXT_PUBLIC_APP_URL: app,
      ASAAS_API_KEY: "", ASAAS_WEBHOOK_TOKEN: "" } });
  server.on("error", () => { process.exitCode = 1; });
  monitor = createInterface({ input: server.stdout });
  monitor.on("line", line => {
    if (!line.startsWith("K1C ")) return;
    const message = JSON.parse(line.slice(4));
    if (message.kind === "server") traces.set(message.id, message);
  });
  let ready = false;
  for (let attempt = 0; attempt < 40 && !ready; attempt++) {
    ready = (await fetch(app + "/login", { signal: AbortSignal.timeout(1800) }).catch(() => null))?.ok;
    if (!ready) await pause(300);
  }
  assert.ok(ready);
  if (fallback) {
    current = "fallback_login_and_csp";
    const manifest = JSON.parse(readFileSync(join(work, ".next/server/server-reference-manifest.json"), "utf8"));
    const login = Object.entries(manifest.node).find(([, entry]) => entry.exportedName === "signInAction")?.[0];
    assert.match(login ?? "", /^[a-f0-9]{42}$/);
    const first = await fetch(app + "/login");
    const second = await fetch(app + "/login");
    const policy = first.headers.get("content-security-policy") ?? "";
    const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];
    assert.ok(nonce && (await first.text()).includes('nonce="' + nonce + '"'));
    assert.match(policy, /strict-dynamic/);
    assert.ok(!second.headers.get("content-security-policy")?.includes(nonce));
    const signedIn = await fetch(app + "/login", {
      method: "POST", redirect: "manual",
      headers: { origin: app, accept: "text/x-component", "content-type": "text/plain;charset=UTF-8", "next-action": login },
      body: JSON.stringify([owner.details, "/dashboard"]),
    });
    assert.ok([200, 303].includes(signedIn.status));
    assert.ok(signedIn.headers.getSetCookie().some(cookie => /sb-.*auth-token/.test(cookie) && /SameSite=Lax/i.test(cookie)));
    const unprotectedFinance = await fetch(app + "/admin/assinaturas", { redirect: "manual" });
    assert.match(unprotectedFinance.headers.get("location") ?? await unprotectedFinance.text(), /\/login|acesso-negado/);
    const renewed = data(await finance.client.auth.refreshSession()).session;
    assert.ok(renewed.access_token);
    assert.equal(data(await finance.client.rpc("finance_capability")), "manager");
    assert.equal((await owner.client.rpc("finance_capability")).error?.code, "42501");
    output({ node_auth: "PASS", nonce_rotation: "PASS", mfa_and_session_refresh: "PASS" });

    current = "fallback_sharp_and_storage";
    const cookie = cookies(owner).map(({ name, value }) => name + "=" + value).join("; ");
    const png = await sharp({ create: { width: 600, height: 520, channels: 4, background: "transparent" } }).png().toBuffer();
    for (const [path, bucket, headers, ref, dimensions] of [
      ["/api/barbershop/logo", "barbershop-logos", { "x-logo-shop": tenant,
        "x-logo-version": createHash("sha256").update("").digest("base64url") }, "logoUrl", [600, 520]],
      ["/api/equipe/foto/" + barber, "barber-photos", { "x-photo-version": "" }, "key", [480, 480]],
    ]) {
      const init = { method: "POST", headers: { origin: app, cookie, "content-type": "image/png", ...headers } };
      const invalid = await fetch(app + path, { ...init, body: "invalid PNG" });
      assert.ok([400, 415, 422].includes(invalid.status));
      const uploaded = await fetch(app + path, { ...init, body: png });
      assert.equal(uploaded.status, 200, bucket);
      const value = (await uploaded.json())[ref];
      let key = value;
      if (ref === "logoUrl") {
        const url = new URL(value);
        assert.equal(url.origin, NEXT_PUBLIC_SUPABASE_URL);
        key = decodeURIComponent(url.pathname.split("/" + bucket + "/")[1]);
      }
      assert.ok(key.startsWith(tenant + "/"));
      objects.push({ bucket, key });
      const file = data(await admin.storage.from(bucket).download(key));
      const info = await sharp(Buffer.from(await file.arrayBuffer())).metadata();
      assert.deepEqual([info.format, info.width, info.height, info.hasAlpha], ["webp", ...dimensions, true]);
      if (bucket === "barber-photos") {
        assert.ok((await finance.client.storage.from(bucket).download(key)).error);
      }
      output({ node_storage: "PASS", bucket, dimensions, invalid_rejected: true });
    }
  }
  const { chromium } = await import(pathToFileURL(C2_QA_PLAYWRIGHT).href);
  browser = await chromium.launch({ executablePath: C2_QA_CHROME, headless: !manual });

  for (const color of ["light", "dark"]) {
    for (const [name, path, session] of [
      ["login", "/login"], ["painel", "/dashboard", owner], ["agenda", "/dashboard/agenda?date=" + day, owner],
      ["agenda-semana", "/dashboard/agenda?view=week&date=" + day, owner],
      ["servicos", "/dashboard/servicos", owner], ["equipe", "/dashboard/equipe", owner],
      ["agendamento", "/agendar/" + tag], ["financeiro", "/admin/assinaturas", finance],
    ]) {
      current = name + "_" + color;
      const context = await browser.newContext({ colorScheme: color, reducedMotion: "reduce", locale: "pt-BR",
        viewport: { width: color === "light" ? 1280 : 375, height: 800 } });
      try {
        if (session) await context.addCookies(cookies(session));
        await context.addInitScript(theme => localStorage.setItem("theme", theme), color);
        const traceId = randomUUID();
        await context.route("**/*", route => {
          const url = new URL(route.request().url());
          if (![app, NEXT_PUBLIC_SUPABASE_URL].includes(url.origin)) return route.abort();
          if (route.request().isNavigationRequest()) return route.continue({ headers: { ...route.request().headers(), "x-lps-qa-request": traceId } });
          return route.continue();
        });
        const page = await context.newPage();
        const result = await page.goto(app + path, { waitUntil: "domcontentloaded", timeout: 20_000 });
        assert.ok(result?.ok() && new URL(page.url()).pathname === path.split("?")[0]);
        const heading = page.getByRole("heading", { level: 1 }).first();
        await heading.waitFor({ timeout: 5000 });
        const cdp = await context.newCDPSession(page);
        const { nodes } = await cdp.send("Accessibility.getFullAXTree");
        const presented = nodes.filter(node => !node.ignored);
        const unnamed = presented.filter(node => ["button","textbox","combobox"].includes(node.role?.value) && !node.name?.value?.trim()).length;
        let focus = 0;
        for (let i = 0; i < 5; i++) {
          await page.keyboard.press("Tab");
          focus += Number(await page.evaluate(() => Boolean(document.activeElement?.matches(":focus-visible"))));
        }
        const layout = await page.evaluate(() => ({
          overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
          reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
        }));
        if (name === "agenda" || name === "agenda-semana") {
          await page.getByText("Cliente sintético QA", { exact: true }).first().waitFor({ timeout: 5000 });
        }
        let modal;
        if (name === "servicos" || name === "equipe") {
          const label = name === "servicos" ? "Novo serviço" : "Novo profissional";
          const trigger = page.getByRole("button", { name: label, exact: true });
          await trigger.focus();
          await page.keyboard.press("Enter");
          const dialog = page.getByRole("dialog", { name: label });
          await dialog.waitFor({ timeout: 5000 });
          await page.waitForFunction(() => Boolean(document.activeElement?.closest('[role="dialog"]')));
          await page.keyboard.press("Shift+Tab");
          const trapped = await dialog.evaluate(element => element.contains(document.activeElement));
          await page.keyboard.press("Escape");
          await dialog.waitFor({ state: "hidden", timeout: 5000 });
          try {
            await page.waitForFunction(text => document.activeElement?.textContent.trim() === text, label, { timeout: 1000 });
          } catch { /* Record exact focus below. */ }
          modal = trapped && await trigger.evaluate(element => element === document.activeElement);
          if (!modal) process.exitCode = 1;
        }
        const trace = traces.get(traceId);
        const calls = trace?.calls.reduce((totals, call) => ({ ...totals, [call.kind]: (totals[call.kind] ?? 0) + 1 }), {});
        output({ screen: name, color, heading: await heading.innerText(), unnamed, focus, ...layout, modal, upstream_calls: calls,
          bytes: (await result.body()).length });
        if (!focus || unnamed || layout.overflow || !layout.reduced) process.exitCode = 1;
      } finally { await context.close(); }
    }
  }
  if (manual) {
    for (const [account, path] of [[owner, "/dashboard/agenda?date=" + day], [finance, "/admin/assinaturas"]]) {
      const context = await browser.newContext({ colorScheme: "dark", locale: "pt-BR" });
      await context.route("**/*", route => {
        const origin = new URL(route.request().url()).origin;
        return [app, NEXT_PUBLIC_SUPABASE_URL].includes(origin) ? route.continue() : route.abort();
      });
      await context.addCookies(cookies(account));
      const page = await context.newPage();
      const result = await page.goto(app + path);
      assert.ok(result?.ok() && new URL(page.url()).pathname === path.split("?")[0]);
    }
    output({ manual: "READY", owner: "/dashboard/agenda", finance: "/admin/assinaturas", expires_after_minutes: 45 });
    const expiry = new AbortController();
    await Promise.race([
      new Promise(resolve => browser.once("disconnected", resolve)),
      pause(45 * 60_000, undefined, { signal: expiry.signal }),
    ]);
    expiry.abort();
  }
} catch (error) {
  output({ failed: current, type: error.cause?.code ?? error.name,
    line: error.stack?.match(/k3a2-accessibility-local\.mjs:(\d+)/)?.[1] });
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (server && server.exitCode === null) server.kill();
  monitor?.close();
  try {
    if (granted) sql("delete from private.financial_operators where grant_reason='" + tag + "'");
    for (const { bucket, key } of objects) data(await admin.storage.from(bucket).remove([key]));
    if (shop) data(await admin.from("barbershops").delete().eq("slug", tag).eq("id", tenant));
    for (const id of accounts) data(await admin.auth.admin.deleteUser(id));
    output({ cleanup: "PASS" });
  } catch {
    output({ cleanup: "FAIL" });
    process.exitCode = 1;
  }
}
