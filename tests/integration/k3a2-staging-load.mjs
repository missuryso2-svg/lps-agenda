import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const project = "kffhoimijhsddodqxezs";
const api = "https://" + project + ".supabase.co";
const origin = "https://lps-agenda-staging.lpsagenda-qa.workers.dev";
const { K3A2_ACCESS, K3A2_ANON, K3A2_SERVICE } = process.env;
assert.ok(K3A2_ACCESS && K3A2_ANON && K3A2_SERVICE);
for (const [token, role] of [[K3A2_ANON, "anon"], [K3A2_SERVICE, "service_role"]]) {
  const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url"));
  assert.equal(claims.ref, project);
  assert.equal(claims.role, role);
}

const paid = process.argv.includes("--k3b1-paid");
const traceTag = paid ? "k3b1-" + randomUUID() : "k3a2-first";
const tag = "qa-" + randomUUID();
const shop = randomUUID(), barber = randomUUID(), service = randomUUID();
const started = performance.now();
const hardDeadline = started + (paid ? 550_000 : 350_000);
const rows = [];
const workerCap = paid ? 240 : 600;
let provisioned = 0, estimatedSubrequests = 0;
const maxAppsUpstream = 4800;
const spent = Number(process.env.K3A2_WORKER_REQUESTS_SPENT ?? "0");
assert.ok(Number.isInteger(spent) && spent >= 0 && spent < workerCap);
let workerRequests = 0, lastStart = 0, stopped = false, phase = "preflight";
let next = Promise.resolve();
function countedFetch(input, init) {
  if (paid && ++provisioned > 50) throw new Error("Fixture action ceiling reached");
  return fetch(input, { ...init, signal: AbortSignal.timeout(10_000) });
}
const admin = createClient(api, K3A2_SERVICE, { global: { fetch: countedFetch },
  auth: { autoRefreshToken: false, persistSession: false } });
const created = [];
let hasShop = false, hasOperator = false, logoKey;
const output = value => console.log(JSON.stringify(value));
const tail = spawn(process.execPath, [
  resolve("node_modules/wrangler/bin/wrangler.js"), "tail", "lps-agenda-staging",
  "--config", "wrangler.k2-staging.jsonc", "--format", "json", "--header", "x-lps-qa-run:" + traceTag,
], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
const monitor = createInterface({ input: tail.stdout });
let rawEvent = "";
let platformSamples = 0;
tail.on("error", () => output({ telemetry: "unavailable" }));
monitor.on("line", line => {
  if (line.startsWith("{")) rawEvent = "";
  if (!rawEvent && !line.startsWith("{")) return;
  rawEvent += line + "\n";
  try {
    const record = JSON.parse(rawEvent);
    rawEvent = "";
    const req = record.event?.request;
    if (!req?.url || req.headers?.["x-lps-qa-run"] !== traceTag) return;
    const path = new URL(req.url).pathname;
    const fixedRoutes = new Set(["/login", "/dashboard", "/dashboard/agenda", "/dashboard/qr", "/admin/assinaturas"]);
    const route = path.startsWith("/agendar/") ? "public_booking"
      : path.startsWith("/_next/static/") ? "asset"
      : fixedRoutes.has(path) ? path : "other";
    platformSamples++;
    output({ platform: route, status: record.event.response?.status, outcome: record.outcome,
      cpu_ms: record.cpuTime, wall_ms: record.wallTime,
      memory_bytes: typeof record.memoryUsage === "number" ? record.memoryUsage : null });
    if (record.outcome === "exceededCpu" || record.outcome === "exceededMemory" || (paid && record.cpuTime >= 850)) stopped = true;
  } catch {
    if (rawEvent.length > 250_000) rawEvent = "";
  }
});

function data(result) {
  if (result.error) throw new Error("Supabase fixture action failed", { cause: result.error });
  return result.data;
}
function sql(statement, readOnly = false) {
  if (paid && !readOnly && ++provisioned > 50) throw new Error("Fixture action ceiling reached");
  return execFileSync(process.execPath, [
    resolve("node_modules/supabase/dist/supabase.js"), "db", "query", "--remote=" + project, readOnly ? "--read-only" : "--yes", "--output", "json", statement,
  ], { encoding: "utf8", timeout: 15_000, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
}
async function createActor(label) {
  const credentials = { email: tag + "-" + label + "@example.test", password: randomUUID() + "Qa!7" };
  const { user } = data(await admin.auth.admin.createUser({ ...credentials, email_confirm: true }));
  created.push(user.id);
  const jar = new Map();
  const client = createServerClient(api, K3A2_ANON, { global: { fetch: countedFetch }, auth: { autoRefreshToken: false },
    cookies: { getAll: () => [...jar.values()], setAll: items => items.forEach(item => jar.set(item.name, item)) } });
  data(await client.auth.signInWithPassword(credentials));
  return { id: user.id, client, credentials, cookie: () => [...jar.values()].filter(({ value }) => value).map(({ name, value }) => name + "=" + value).join("; ") };
}
function totp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret.toUpperCase().replace(/=+$/, "")].map(x => alphabet.indexOf(x).toString(2).padStart(5, "0")).join("");
  const bytes = Buffer.from(bits.match(/.{8}/g).map(x => Number.parseInt(x, 2)));
  const time = Buffer.alloc(8);
  time.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", bytes).update(time).digest();
  return String((digest.readUInt32BE(digest.at(-1) & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
function permit(name) {
  const turn = next.then(async () => {
    await pause(Math.max(0, 550 - (performance.now() - lastStart)));
    // Reserve a conservative allowance for each dynamic route. Assets bypass Supabase.
    const reserve = name === "js_asset" ? 0 : 48;
    if (stopped || workerRequests + spent >= workerCap || performance.now() >= hardDeadline ||
      (paid && estimatedSubrequests + reserve > maxAppsUpstream)) throw new Error("Campaign stopped");
    estimatedSubrequests += reserve;
    lastStart = performance.now();
    workerRequests += 1;
  });
  next = turn.catch(() => {});
  return turn;
}
async function worker(name, path, { cookie, allow = [200], access = true, method = "GET", body, headers = {} } = {}) {
  assert.ok(path.startsWith("/") && !path.startsWith("//"));
  await permit(name);
  const begin = performance.now();
  try {
    const response = await fetch(origin + path, {
      method, body, redirect: "manual",
      headers: { ...(access ? { "cf-access-token": K3A2_ACCESS } : {}), ...(cookie ? { cookie } : {}),
        "x-lps-qa-run": traceTag, ...headers },
      signal: AbortSignal.timeout(Math.max(1, Math.min(10_000, hardDeadline - performance.now()))),
    });
    const ttfb = Math.round(performance.now() - begin);
    const text = await response.text();
    const sample = { name, phase, status: response.status, ttfb, ms: Math.round(performance.now() - begin),
      bytes: Buffer.byteLength(text), worker1102: response.status >= 500 && /\b1102\b/.test(text) };
    rows.push(sample);
    output(sample);
    if (response.status === 429 || response.status >= 500 || !allow.includes(response.status) || sample.worker1102) throw new Error("Unexpected ingress response");
    return { response, text };
  } catch (problem) {
    stopped = true;
    throw problem;
  }
}
function privateResult(result, expected) {
  assert.match(result.response.headers.get("cache-control") ?? "", /private|no-store/);
  assert.match(result.response.headers.get("content-security-policy") ?? "", /nonce-/);
  assert.match(result.text, expected);
}
async function references(html, required) {
  const found = new Map();
  const assets = [...new Set([...html.matchAll(/<script[^>]*src="(\/_next\/static\/[^"]+\.js)"/g)].map(match => match[1]))];
  for (const path of assets.slice(0, 30)) {
    const { text } = await worker("js_asset", path);
    for (const match of text.matchAll(/createServerReference\)\("([a-f0-9]{42})",[^;]{0,160}?"(signInAction|getPublicAvailabilityAction|createPublicBookingAction)"\)/g)) {
      found.set(match[2], match[1]);
    }
    if (required.every(name => found.has(name))) break;
  }
  return found;
}
const post = (id, body) => ({ method: "POST", body: JSON.stringify(body),
  headers: { origin, accept: "text/x-component", "content-type": "text/plain;charset=UTF-8", "next-action": id } });
function percentiles(items) {
  const list = items.map(item => item.ms).sort((a,b) => a-b);
  return Object.fromEntries([50,95,99].map(p => ["p" + p, list[Math.ceil(p / 100 * list.length) - 1] ?? null]));
}

try {
  output({ started_at: new Date().toISOString(), paid });
  await pause(2500);
  const anonymous = await worker("access_anonymous", "/login", { access: false, allow: [302,403] });
  assert.match(anonymous.response.headers.get("location") ?? "", /cloudflareaccess/);
  const loginPage = await worker("login_page", "/login");
  assert.match(loginPage.text, /Entrar/);
  assert.match(sql("select enabled from private.automatic_premium_trial_activation", true).trim(), /false/);
  assert.match(sql("select enabled from private.manual_trial_activation", true).trim(), /false/);

  phase = "synthetic_fixtures";
  if (paid) {
    const snapshot = sql("select count(*) filter (where wait_event_type='Lock') locks, count(*) filter (where state='active') active from pg_stat_activity where datname=current_database()", true);
    output({ database_before: JSON.parse(snapshot).rows[0] });
  }
  const owner = await createActor("owner");
  const finance = await createActor("finance");
  data(await admin.from("barbershops").insert({ id: shop, name: "Barbearia sintética K3-A2", slug: tag }));
  hasShop = true;
  data(await admin.from("barbershop_members").insert({ barbershop_id: shop, user_id: owner.id, role: "owner" }));
  data(await admin.from("barbers").insert({ id: barber, barbershop_id: shop, name: "Profissional QA" }));
  data(await admin.from("services").insert({ id: service, barbershop_id: shop, name: "Serviço QA", duration_minutes: 30, price_cents: 6500 }));
  data(await admin.from("barber_services").insert({ barbershop_id: shop, barber_id: barber, service_id: service }));
  const day = new Date(Date.now() + 172_800_000);
  day.setUTCHours(15, 0, 0, 0);
  const date = day.toISOString().slice(0, 10), weekday = day.getUTCDay();
  data(await admin.from("business_hours").insert({ barbershop_id: shop, weekday, opens_at: "09:00", closes_at: "18:00" }));
  data(await admin.from("barber_working_hours").insert({ barbershop_id: shop, barber_id: barber, weekday, starts_at: "09:00", ends_at: "18:00" }));
  assert.equal(data(await admin.rpc("get_barbershop_booking_access", { p_barbershop_id: shop })).allowed, true);
  sql("insert into private.financial_operators(user_id,level,infrastructure_identity,grant_reason) values ('" + finance.id + "','operator',session_user,'" + tag + "')");
  hasOperator = true;
  assert.equal((await finance.client.rpc("finance_capability")).error?.code, "LP037");
  const factor = data(await finance.client.auth.mfa.enroll({ factorType: "totp" }));
  data(await finance.client.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(factor.totp.secret) }));
  assert.equal(data(await finance.client.auth.mfa.getAuthenticatorAssuranceLevel()).currentLevel, "aal2");
  data(await finance.client.rpc("finance_capability"));

  phase = "action_calibration";
  const loginActions = await references(loginPage.text, ["signInAction"]);
  const loginId = loginActions.get("signInAction");
  if (loginId) {
    const login = await worker("sign_in_action", "/login",
      { ...post(loginId, [owner.credentials, "/dashboard"]), allow: [200,303] });
    assert.ok(login.response.headers.getSetCookie().some(x => /sb-.*auth-token/.test(x) && /; Secure\b/i.test(x)));
  }
  const paths = "/agendar/" + tag;
  const publicPage = await worker("public_booking", paths);
  const booking = await references(publicPage.text, ["getPublicAvailabilityAction", "createPublicBookingAction"]);
  const available = booking.get("getPublicAvailabilityAction");
  const reserve = booking.get("createPublicBookingAction");
  output({ phase, loginAction: Boolean(loginId), availabilityAction: Boolean(available), bookingAction: Boolean(reserve) });

  const operations = [
    async () => { privateResult(await worker("dashboard", "/dashboard", { cookie: owner.cookie() }), /Barbearia sintética K3-A2/); },
    async () => { privateResult(await worker("agenda", "/dashboard/agenda?date=" + date, { cookie: owner.cookie() }), /Agenda diária/); },
    async () => { privateResult(await worker("qr", "/dashboard/qr", { cookie: owner.cookie() }), /data:image\/png;base64,/); },
    async () => { const r = await worker("finance_aal2", "/admin/assinaturas", { cookie: finance.cookie() }); privateResult(r, /Visão financeira/); },
    async () => { await worker("public_booking", paths); },
    ...(paid ? [async () => privateResult(await worker("agenda_week", "/dashboard/agenda?view=week&date=" + date, { cookie: owner.cookie() }), /Agenda semanal/)] : []),
  ];
  if (paid) assert.ok(loginId && available && reserve, "Server Actions required");
  if (available) operations.push(async () => {
    const result = await worker("availability", paths, post(available, [{ slug: tag, serviceId: service, barberId: barber, date }]));
    assert.match(result.text, /"status":"success"/);
  });
  if (reserve) {
    const input = { slug: tag, serviceId: service, barberId: barber, date, time: "14:00",
      fullName: "Cliente sintético K3A2", phone: "11943219999", email: "" };
    const attempts = [input, { ...input, phone: "11943219998" }];
    if (paid) {
      const simultaneous = await Promise.all(attempts.map(value => worker("reservation_race", paths, post(reserve, [value]))));
      assert.equal(simultaneous.filter(result => /"status":"success"/.test(result.text)).length, 1);
      assert.equal(simultaneous.filter(result => /"status":"error"/.test(result.text)).length, 1);
    } else {
      const first = await worker("synthetic_reservation", paths, post(reserve, [input]));
      assert.match(first.text, /"status":"success"/);
      const same = await worker("synthetic_slot_conflict", paths, post(reserve, [attempts[1]]));
      assert.match(same.text, /"status":"error"/);
    }
    const count = await admin.from("appointments").select("id", { count: "exact", head: true }).eq("barbershop_id", shop);
    assert.ifError(count.error);
    assert.equal(count.count, 1);
    if (paid) output({ reservations_written: count.count, submitted: attempts.length });
  }

  if (paid) {
    phase = "images";
    const logo = "/api/barbershop/logo";
    const emptyVersion = createHash("sha256").update("").digest("base64url");
    const headers = { origin, "content-type": "image/png", "x-logo-shop": shop, "x-logo-version": emptyVersion };
    const logoPost = { cookie: owner.cookie(), method: "POST", headers };
    const png = await sharp({ create: { width: 120, height: 60, channels: 4, background: "transparent" } }).png().toBuffer();
    await worker("invalid_logo", logo, { ...logoPost, body: Buffer.from("invalid PNG"), allow: [400, 415, 422] });
    const result = await worker("valid_logo", logo, { ...logoPost, body: png });
    const dataUrl = new URL(JSON.parse(result.text).logoUrl);
    assert.equal(dataUrl.origin, api);
    logoKey = decodeURIComponent(dataUrl.pathname.split("/barbershop-logos/")[1]);
    assert.ok(logoKey.startsWith(shop + "/") && logoKey.endsWith(".webp"));
    const persisted = data(await admin.storage.from("barbershop-logos").download(logoKey));
    const image = await sharp(Buffer.from(await persisted.arrayBuffer())).metadata();
    assert.deepEqual([image.format, image.width, image.height, image.hasAlpha], ["webp", 120, 60, true]);
    output({ images: "PASS", uploads: 2 });
  }
  let slowWaves = 0;
  for (const vus of [1, 3, 5]) {
    phase = "vu_" + vus;
    const start = rows.length, begin = performance.now();
    let operation = 0;
    const team = Array.from({ length: vus }, async () => {
      while (!stopped) {
        const index = operation++;
        if (index >= operations.length * (paid ? 3 : 2)) return;
        try { await operations[index % operations.length](); }
        catch (failure) { stopped = true; throw failure; }
      }
    });
    const result = await Promise.allSettled(team);
    const samples = rows.slice(start);
    const latency = percentiles(samples);
    output({ phase, attempts: samples.length, elapsed_ms: Math.round(performance.now() - begin), ...latency,
      errors429: samples.filter(x => x.status === 429).length, errors5xx: samples.filter(x => x.status >= 500).length,
      errors1102: samples.filter(x => x.worker1102).length });
    if (result.some(item => item.status === "rejected")) throw new Error("Wave stopped");
    if (latency.p95 > 2000) slowWaves++; else slowWaves = 0;
    if (slowWaves >= 2) throw new Error("Latency threshold reached");
  }
  phase = "finance_refresh";
  const began = performance.now();
  data(await finance.client.auth.refreshSession());
  assert.equal(data(await finance.client.auth.mfa.getAuthenticatorAssuranceLevel()).currentLevel, "aal2");
  data(await finance.client.rpc("finance_capability"));
  output({ phase, supabase_refresh_and_capability_ms: Math.round(performance.now() - began) });
  await operations[3]();
  if (paid) output({ database_after: JSON.parse(sql("select count(*) filter (where wait_event_type='Lock') locks, count(*) filter (where state='active') active from pg_stat_activity where datname=current_database()", true)).rows[0] });
} catch (problem) {
  const line = problem.stack?.match(/k3a2-staging-load\.mjs:(\d+)/)?.[1];
  output({ failed: phase, type: problem.cause?.code ?? problem.name, line });
  process.exitCode = 1;
} finally {
  try {
    if (hasOperator) sql("delete from private.financial_operators where grant_reason='" + tag + "'");
    if (logoKey) data(await admin.storage.from("barbershop-logos").remove([logoKey]));
    if (hasShop) data(await admin.from("barbershops").delete().eq("id", shop).eq("slug", tag));
    for (const id of created) data(await admin.auth.admin.deleteUser(id));
    output({ cleanup: "PASS", worker_requests: workerRequests, elapsed_ms: Math.round(performance.now() - started),
      fixture_http_actions: paid ? provisioned : undefined, reserved_upstream: paid ? estimatedSubrequests : undefined, finished_at: new Date().toISOString() });
  } catch {
    output({ cleanup: "FAIL", worker_requests: workerRequests });
    process.exitCode = 1;
  }
  await pause(1000);
  tail.kill();
  monitor.close();
  output({ platform_samples: platformSamples });
}
