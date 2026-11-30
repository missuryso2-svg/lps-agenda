import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const ref = "kffhoimijhsddodqxezs";
const endpoint = "https://" + ref + ".supabase.co";
const origin = "https://lps-agenda-staging.lpsagenda-qa.workers.dev";
const active = "fa3b49f0-b6d9-4584-b5ec-cc498fb11c4a";
const previous = "26232e89-fc8b-491f-bb78-9985d1ef61ab";
const wrangler = resolve("node_modules/wrangler/bin/wrangler.js");
const supabase = resolve("node_modules/supabase/dist/supabase.js");
const access = process.env.K3_ROLLBACK_ACCESS;
const anon = process.env.K3_ROLLBACK_ANON;
const serviceRole = process.env.K3_ROLLBACK_SERVICE;
assert.ok(access);
for (const [key, role] of [[anon, "anon"], [serviceRole, "service_role"]]) {
  const claims = JSON.parse(Buffer.from(key.split(".")[1], "base64url"));
  assert.equal(claims.ref, ref);
  assert.equal(claims.role, role);
}

const admin = createClient(endpoint, serviceRole, { auth: { autoRefreshToken: false, persistSession: false } });
const tag = "k3-rollback-" + randomUUID();
const shop = randomUUID();
const accounts = [];
const bucket = admin.storage.from("barbershop-logos");
const observed = { requests: 0 };
let lastRequest = 0, granted, fixture, attempted = false, pathname, phase = "preflight";

function cli(script, args) {
  return execFileSync(process.execPath, [script, ...args], {
    encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 35_000, windowsHide: true,
  }).trim();
}

function cf(...args) {
  return cli(wrangler, [...args, "--config", "wrangler.k2-staging.jsonc"]);
}

function currentVersion() {
  const deployments = JSON.parse(cf("deployments", "list", "--json"));
  const [latest] = deployments.sort((a, b) => b.created_on.localeCompare(a.created_on));
  assert.deepEqual(latest.versions.map(v => v.percentage), [100]);
  return latest.versions[0].version_id;
}

function sql(query, readOnly = true) {
  const args = ["db", "query", "--remote=" + ref, "--output-format", "json", readOnly ? "--read-only" : "--yes", query];
  return JSON.parse(cli(supabase, args)).rows;
}

function data(result) {
  if (result.error) throw new Error("Staging operation failed", { cause: result.error });
  return result.data;
}

function log(result) { console.log(JSON.stringify(result)); }

async function request(path, { actor, anonymous = false, method = "GET", headers = {}, body, expected = 200 } = {}) {
  pathname = path.split("?")[0];
  await pause(Math.max(0, 550 - (performance.now() - lastRequest)));
  assert.ok(++observed.requests <= 60, "Staging HTTP cap");
  lastRequest = performance.now();
  const result = await fetch(origin + path, { method, body, redirect: "manual",
    headers: { ...(anonymous ? {} : { "cf-access-token": access }), ...(actor ? { cookie: actor.cookie() } : {}), ...headers },
    signal: AbortSignal.timeout(12_000) });
  assert.ok([expected].flat().includes(result.status), phase + " status " + result.status);
  return result;
}

async function actor(label) {
  const credentials = { email: tag + "-" + label + "@example.test", password: randomUUID() + "Qa!8" };
  const { user } = data(await admin.auth.admin.createUser({ ...credentials, email_confirm: true }));
  accounts.push(user.id);
  const jar = new Map();
  const client = createServerClient(endpoint, anon, {
    auth: { autoRefreshToken: false },
    cookies: { getAll: () => [...jar.values()], setAll: values => values.forEach(item => jar.set(item.name, item)) },
  });
  data(await client.auth.signInWithPassword(credentials));
  assert.ok([...jar.values()].some(item => item.name.startsWith("sb-" + ref + "-auth-token") && item.value));
  return { id: user.id, client, credentials, cookie: () => [...jar.values()].filter(item => item.value).map(item => item.name + "=" + item.value).join("; ") };
}

function totp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret.replace(/=+$/, "").toUpperCase()].map(value => alphabet.indexOf(value).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g).map(value => parseInt(value, 2)));
  const now = Buffer.alloc(8);
  now.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", key).update(now).digest();
  return String((digest.readUInt32BE(digest.at(-1) & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

async function assertClosed() {
  const [row] = sql("select (select count(*)::int from supabase_migrations.schema_migrations) as migrations, exists(select 1 from private.automatic_premium_trial_activation where enabled) as auto, exists(select 1 from private.manual_trial_activation where enabled) as manual");
  assert.deepEqual(row, { migrations: 37, auto: false, manual: false });
  const settings = await fetch(endpoint + "/auth/v1/settings", { headers: { apikey: anon }, signal: AbortSignal.timeout(8_000) });
  assert.equal(settings.status, 200);
  assert.equal((await settings.json()).disable_signup, true);
}

async function denied(path) {
  const response = await request(path, { anonymous: true, expected: 302 });
  assert.equal(new URL(response.headers.get("location")).hostname, "orange-star-75c0.cloudflareaccess.com");
}

async function smoke(owner, outside, finance, row, date, png) {
  await denied("/login");
  const login = await request("/login");
  const html = await login.text();
  const policy = login.headers.get("content-security-policy") ?? "";
  const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];
  assert.ok(nonce && html.includes('nonce="' + nonce + '"') && policy.includes("'strict-dynamic'"));
  assert.ok(!policy.includes("'unsafe-eval'"));
  assert.equal(login.headers.has("content-security-policy-report-only"), false);
  const redirect = await request("/dashboard", { expected: [302, 303, 307, 308] });
  assert.equal(new URL(redirect.headers.get("location"), origin).pathname, "/login");
  const assets = [...new Set([...html.matchAll(/<script[^>]*src="(\/_next\/static\/[^"]+\.js)"/g)].map(match => match[1]))];
  let action;
  for (const path of assets.slice(0, 10)) {
    const code = await (await request(path)).text();
    action = code.match(/createServerReference\)\("([a-f0-9]{42})",[^;]{0,160}?"signInAction"/)?.[1];
    if (action) break;
  }
  assert.ok(action, "App login action missing");
  const authResult = await request("/login", {
    method: "POST",
    headers: { origin, "content-type": "text/plain;charset=UTF-8", "next-action": action, accept: "text/x-component" },
    body: JSON.stringify([owner.credentials, "/dashboard"]), expected: [200, 303],
  });
  assert.ok(authResult.headers.getSetCookie().some(line =>
    line.startsWith("sb-" + ref + "-auth-token") && /; Secure\b/i.test(line) && /; SameSite=Lax\b/i.test(line)));
  const schedule = await request("/dashboard/agenda?date=" + date, { actor: owner });
  assert.match(schedule.headers.get("cache-control"), /no-store|private/);
  assert.doesNotMatch(await schedule.text(), /Conecte o Supabase/);
  await request("/admin/assinaturas", { actor: finance });
  assert.equal(data(await finance.client.auth.mfa.getAuthenticatorAssuranceLevel()).currentLevel, "aal2");
  data(await finance.client.rpc("finance_capability"));
  assert.deepEqual(data(await owner.client.from("appointments").select("id,price_cents,created_by").eq("id", row.id).single()), row);
  assert.deepEqual(data(await outside.client.from("appointments").select("id").eq("id", row.id)), []);
  const refKey = data(await admin.from("barbershops").select("logo_url").eq("id", shop).single()).logo_url;
  const version = key => createHash("sha256").update(key ?? "").digest("base64url");
  const headers = { origin, "x-logo-shop": shop, "x-logo-version": version(refKey), "content-type": "image/png" };
  await request("/api/barbershop/logo", { actor: owner, headers, method: "POST", body: png });
  const key = data(await admin.from("barbershops").select("logo_url").eq("id", shop).single()).logo_url;
  assert.ok(key.startsWith(shop + "/"));
  const image = await sharp(Buffer.from(await data(await bucket.download(key)).arrayBuffer())).metadata();
  assert.equal(image.format, "webp");
  await request("/api/barbershop/logo", { actor: owner, headers: { ...headers, "x-logo-version": version(key) }, method: "DELETE" });
  await assertClosed();
  log({ phase, access: true, strictCsp: true, privateSession: true, aal2: true, schedule: true, historicalRow: true, tenantIsolation: true, imagesWebp: true, gatesClosed: true });
}

function activate(version, message) {
  const start = performance.now();
  cf("rollback", version, "--yes", "--message", message);
  assert.equal(currentVersion(), version);
  return start;
}

try {
  assert.equal(currentVersion(), active);
  await assertClosed();
  await denied("/api/barbershop/logo");
  await request("/login");
  for (const version of [active, previous]) {
    const saved = JSON.parse(cf("versions", "view", version, "--json"));
    const bindings = saved.resources.bindings;
    const listed = (name, type, value) => bindings.some(b => b.name === name && b.type === type && (value === undefined || b.text === value));
    assert.ok(listed("NEXT_PUBLIC_SUPABASE_URL", "plain_text", endpoint));
    assert.ok(listed("NEXT_PUBLIC_APP_URL", "plain_text", origin));
    assert.ok(listed("CSP_ENFORCE", "plain_text", "true"));
    assert.ok(listed("MANUAL_TRIAL_ONBOARDING_ENABLED", "plain_text", "false"));
    assert.ok(listed("ADSENSE_ENABLED", "plain_text", "false"));
    assert.ok(listed("UPLOAD_IMAGES", "images") && listed("ASSETS", "assets"));
    assert.ok(listed("SUPABASE_SERVICE_ROLE_KEY", "secret_text") && listed("NEXT_PUBLIC_SUPABASE_ANON_KEY", "secret_text"));
  }
  phase = "fixtures";
  const owner = await actor("owner"), outside = await actor("other"), finance = await actor("finance");
  const otherShop = randomUUID();
  fixture = [shop, otherShop];
  data(await admin.from("barbershops").insert([{ id: shop, name: "Barbearia QA rollback", slug: tag }, { id: otherShop, name: "Barbearia QA isolamento", slug: tag + "-other" }]));
  data(await admin.from("barbershop_members").insert([{ barbershop_id: shop, user_id: owner.id, role: "owner" }, { barbershop_id: otherShop, user_id: outside.id, role: "owner" }]));
  const barber = data(await admin.from("barbers").insert({ barbershop_id: shop, name: "Profissional QA rollback" }).select("id").single()).id;
  const service = data(await admin.from("services").insert({ barbershop_id: shop, name: "Serviço QA", duration_minutes: 30, price_cents: 6500 }).select("id").single()).id;
  const customer = data(await admin.from("customers").insert({ barbershop_id: shop, full_name: "Cliente QA rollback", phone: "11999990000" }).select("id").single()).id;
  data(await admin.from("barber_services").insert({ barbershop_id: shop, service_id: service, barber_id: barber }));
  const date = new Date(Date.now() + 172_800_000);
  date.setUTCHours(15, 0, 0, 0);
  const week = date.getUTCDay();
  data(await admin.from("business_hours").insert({ barbershop_id: shop, weekday: week, opens_at: "09:00", closes_at: "18:00" }));
  data(await admin.from("barber_working_hours").insert({ barbershop_id: shop, barber_id: barber, weekday: week, starts_at: "09:00", ends_at: "18:00" }));
  const row = data(await owner.client.from("appointments").insert({ barbershop_id: shop, barber_id: barber, service_id: service,
    customer_id: customer, starts_at: date.toISOString(), ends_at: new Date(+date + 1_800_000).toISOString(),
    status: "scheduled", price_cents: 6500, created_by: owner.id }).select("id,price_cents,created_by").single());
  assert.equal(row.price_cents, 6500);
  assert.equal(row.created_by, owner.id);
  granted = finance.id;
  sql("insert into private.financial_operators(user_id,level,infrastructure_identity,grant_reason) values ('" + granted + "','operator',session_user,'" + tag + "')", false);
  assert.equal((await finance.client.rpc("finance_capability")).error?.code, "LP037");
  const factor = data(await finance.client.auth.mfa.enroll({ factorType: "totp" }));
  data(await finance.client.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(factor.totp.secret) }));
  const png = await sharp({ create: { width: 512, height: 512, channels: 4, background: "#434852a0" } }).png().toBuffer();
  phase = "baseline";
  await smoke(owner, outside, finance, row, date.toISOString().slice(0, 10), png);
  phase = "rollback";
  attempted = true;
  const back = activate(previous, "K3-B.1 staging recovery exercise");
  await smoke(owner, outside, finance, row, date.toISOString().slice(0, 10), png);
  log({ phase, firstSuccessfulFullSmokeMs: Math.round(performance.now() - back) });
  phase = "restore";
  const forward = activate(active, "K3-B.1 restore original staging version");
  attempted = false;
  await smoke(owner, outside, finance, row, date.toISOString().slice(0, 10), png);
  log({ phase, firstSuccessfulFullSmokeMs: Math.round(performance.now() - forward), finalVersion: active });
} catch (error) {
  log({ fail: phase, path: pathname, kind: error.name, code: error.cause?.code ?? error.code ?? null, source: error.stack?.match(/k3b1-worker-rollback\.mjs:(\d+)/)?.[1] });
  process.exitCode = 1;
} finally {
  if (attempted) {
    try {
      if (currentVersion() !== active) activate(active, "K3-B.1 restore after failed staging smoke");
      log({ restoredAfterFailure: currentVersion() === active });
    } catch { log({ critical: "Could not confirm original deployment" }); process.exitCode = 1; }
  }
  try {
    if (granted) sql("delete from private.financial_operators where user_id='" + granted + "' and grant_reason='" + tag + "'", false);
    if (fixture) {
      const entries = data(await bucket.list(shop));
      const keys = entries.filter(entry => entry.id).map(entry => shop + "/" + entry.name);
      if (keys.length) data(await bucket.remove(keys));
      data(await admin.from("barbershops").delete().in("id", fixture));
    }
    for (const user of accounts) data(await admin.auth.admin.deleteUser(user));
    await assertClosed();
    log({ cleanup: true, requests: observed.requests, finalVersion: currentVersion() });
  } catch { log({ cleanup: false }); process.exitCode = 1; }
}
