import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as sleep } from "node:timers/promises";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

const ref = "kffhoimijhsddodqxezs";
const endpoint = `https://${ref}.supabase.co`;
const origin = "https://lps-agenda-staging.lpsagenda-qa.workers.dev";
const { K3A3_ACCESS, K3A3_ANON, K3A3_SERVICE, K3A3_NEW_VERSION, K3A3_OLD_VERSION } = process.env;
const uuid = /^[a-f0-9-]{36}$/;
assert.ok(K3A3_ACCESS && uuid.test(K3A3_NEW_VERSION) && uuid.test(K3A3_OLD_VERSION));
assert.notEqual(K3A3_NEW_VERSION, K3A3_OLD_VERSION);
for (const [value, role] of [[K3A3_ANON, "anon"], [K3A3_SERVICE, "service_role"]]) {
  const claims = JSON.parse(Buffer.from(value.split(".")[1], "base64url"));
  assert.equal(claims.ref, ref);
  assert.equal(claims.role, role);
}
const wrangler = resolve("node_modules/wrangler/bin/wrangler.js");
const config = "wrangler.k2-staging.jsonc";
const cohort = "k3a3-" + randomUUID();
const deadline = performance.now() + 340_000;
const admin = createClient(endpoint, K3A3_SERVICE, { auth: { autoRefreshToken: false, persistSession: false } });
const accounts = [], samples = [], telemetry = { before: [], after: [] };
const shop = randomUUID();
let shopCreated = false, activeCandidate = false, stopped = false, hitCount = 0, lastStart = 0, phase = "preflight";
let turn = Promise.resolve(), tail, lines;

const output = row => console.log(JSON.stringify(row));
function data(result) {
  if (result.error) throw new Error("Fixture API refused operation", { cause: result.error });
  return result.data;
}
function activate(id) {
  execFileSync(process.execPath, [wrangler, "versions", "deploy", id + "@100%", "--yes", "--config", config],
    { timeout: 40_000, windowsHide: true, stdio: "pipe" });
}
function quantiles(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  return Object.fromEntries([50, 95, 99].map(p => ["p" + p, sorted[Math.ceil(sorted.length * p / 100) - 1] ?? null]));
}
async function actor(label) {
  const credentials = { email: `${cohort}-${label}@example.test`, password: randomUUID() + "Qa!8" };
  const { user } = data(await admin.auth.admin.createUser({ ...credentials, email_confirm: true }));
  accounts.push(user.id);
  const jar = new Map();
  const client = createServerClient(endpoint, K3A3_ANON, { auth: { autoRefreshToken: false },
    cookies: { getAll: () => [...jar.values()], setAll: values => values.forEach(item => jar.set(item.name, item)) } });
  data(await client.auth.signInWithPassword(credentials));
  return { id: user.id, client, cookie: [...jar.values()].filter(x => x.value).map(x => x.name + "=" + x.value).join("; ") };
}
async function worker(path, { access = true, cookie, statuses = [200], label = "control" } = {}) {
  const slot = turn.then(async () => {
    await sleep(Math.max(0, 550 - (performance.now() - lastStart)));
    assert.ok(!stopped && performance.now() < deadline && hitCount < 80);
    hitCount++;
    lastStart = performance.now();
  });
  turn = slot.catch(() => {});
  await slot;
  const start = performance.now();
  try {
    const response = await fetch(origin + path, { redirect: "manual",
      headers: { ...(access ? { "cf-access-token": K3A3_ACCESS } : {}), ...(cookie ? { cookie } : {}),
        "x-lps-qa-run": cohort, "x-lps-qa-phase": phase },
      signal: AbortSignal.timeout(Math.max(1, Math.min(10_000, deadline - start))),
    });
    const ttfb = Math.round(performance.now() - start);
    const text = await response.text();
    const sample = { phase, label, status: response.status, ms: Math.round(performance.now() - start), ttfb,
      body_bytes_decoded: Buffer.byteLength(text), body_bytes_encoded: Number(response.headers.get("content-length")) || null,
      error1102: response.status >= 500 && /\b1102\b/.test(text) };
    samples.push(sample);
    output(sample);
    assert.ok(statuses.includes(response.status) && !sample.error1102);
    return { response, text };
  } catch (error) {
    stopped = true;
    throw error;
  }
}
function startTail() {
  tail = spawn(process.execPath, [wrangler, "tail", "lps-agenda-staging", "--config", config, "--format", "json", "--header", "x-lps-qa-run:" + cohort],
    { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
  lines = createInterface({ input: tail.stdout });
  let raw = "";
  lines.on("line", line => {
    if (line.startsWith("{")) raw = "";
    if (!raw && !line.startsWith("{")) return;
    raw += line + "\n";
    try {
      const row = JSON.parse(raw);
      raw = "";
      const headers = row.event?.request?.headers;
      const bucket = telemetry[headers?.["x-lps-qa-phase"]];
      if (headers?.["x-lps-qa-run"] !== cohort || !bucket) return;
      if (row.outcome === "exceededCpu" || row.outcome === "exceededMemory") stopped = true;
      if (new URL(row.event.request.url).pathname === "/dashboard/agenda") {
        const metric = { version: row.scriptVersion?.id ?? null, cpu_ms: row.cpuTime ?? null, wall_ms: row.wallTime ?? null,
          memory_bytes: typeof row.memoryUsage === "number" ? row.memoryUsage : null, outcome: row.outcome };
        bucket.push(metric);
        output({ platform: headers["x-lps-qa-phase"], ...metric });
      }
    } catch { if (raw.length > 200_000) raw = ""; }
  });
}
async function accessChecks() {
  for (const path of ["/login", "/dashboard/agenda", "/api/barbershop/logo"]) {
    const denied = await worker(path, { access: false, statuses: [302, 403] });
    assert.match(denied.response.headers.get("location") ?? "", /cloudflareaccess/);
  }
  const login = await worker("/login");
  assert.match(login.text, /Entrar/);
  assert.match(login.response.headers.get("content-security-policy") ?? "", /nonce-/);
  assert.equal(login.response.headers.has("content-security-policy-report-only"), false);
  const asset = login.text.match(/(?:src|href)="(\/_next\/static\/[^"]+)"/)?.[1];
  assert.ok(asset);
  const denied = await worker(asset, { access: false, statuses: [302, 403] });
  assert.match(denied.response.headers.get("location") ?? "", /cloudflareaccess/);
  await worker(asset);
}
try {
  startTail();
  await accessChecks();
  const [owner, outside] = await Promise.all([actor("owner"), actor("outsider")]);
  data(await admin.from("barbershops").insert({ id: shop, slug: cohort, name: "Barbearia QA agenda" }));
  shopCreated = true;
  data(await admin.from("barbershop_members").insert({ user_id: owner.id, barbershop_id: shop, role: "owner" }));
  const barber = data(await admin.from("barbers").insert({ barbershop_id: shop, name: "Histórico profissional QA" }).select("id").single()).id;
  const service = data(await admin.from("services").insert({ barbershop_id: shop, name: "Serviço QA", duration_minutes: 30, price_cents: 6500 }).select("id").single()).id;
  const customer = data(await admin.from("customers").insert({ barbershop_id: shop, full_name: "Cliente sintético K3A3" }).select("id").single()).id;
  const date = new Date(Date.now() + 2 * 86_400_000);
  date.setUTCHours(15, 0, 0, 0);
  const weekday = date.getUTCDay();
  data(await admin.from("barber_services").insert({ barbershop_id: shop, barber_id: barber, service_id: service }));
  data(await admin.from("business_hours").insert({ barbershop_id: shop, weekday, opens_at: "09:00", closes_at: "18:00" }));
  data(await admin.from("barber_working_hours").insert({ barbershop_id: shop, barber_id: barber, weekday, starts_at: "09:00", ends_at: "18:00" }));
  const history = data(await owner.client.from("appointments").insert({ barbershop_id: shop, barber_id: barber, service_id: service,
    customer_id: customer, starts_at: date.toISOString(), ends_at: new Date(+date + 1_800_000).toISOString(),
    status: "scheduled", price_cents: 6500, notes: "Fixture controlada de projeção" }).select("*").single());
  data(await admin.from("barbers").update({ is_active: false }).eq("id", barber).eq("barbershop_id", shop));
  data(await admin.from("services").update({ price_cents: 7800 }).eq("id", service).eq("barbershop_id", shop));
  assert.equal(data(await admin.rpc("get_barbershop_booking_access", { p_barbershop_id: shop })).allowed, true);
  assert.deepEqual(data(await outside.client.from("appointments").select("id").eq("id", history.id)), []);
  const columns = "id,customer_id,barber_id,service_id,starts_at,ends_at,status,price_cents,notes,cancel_reason";
  const old = data(await owner.client.from("appointments").select("*").eq("id", history.id).single());
  const projected = data(await owner.client.from("appointments").select(columns).eq("id", history.id).single());
  assert.deepEqual(projected, Object.fromEntries(columns.split(",").map(key => [key, old[key]])));
  assert.equal(old.price_cents, 6500);
  assert.equal(old.created_by, owner.id);
  output({ data_api: { full_json_bytes: Buffer.byteLength(JSON.stringify(old)), projected_json_bytes: Buffer.byteLength(JSON.stringify(projected)),
    author: "PASS", price_history: "PASS", rls_outside: "PASS", coverage: "PASS" } });

  for (const checkpoint of ["before", "after"]) {
    phase = checkpoint;
    if (checkpoint === "after") {
      activeCandidate = true;
      activate(K3A3_NEW_VERSION);
      await accessChecks();
    }
    let slow = 0;
    for (const concurrency of [1, 3, 5]) {
      const start = samples.length;
      const wave = await Promise.allSettled(Array.from({ length: concurrency }, async (_, i) => {
        for (let n = 0; n < 2; n++) {
          const week = (i + n) % 2 === 0;
          const query = (week ? "?view=week&date=" : "?date=") + date.toISOString().slice(0, 10);
          const result = await worker("/dashboard/agenda" + query, { cookie: owner.cookie, label: week ? "week" : "day" });
          assert.match(result.response.headers.get("cache-control") ?? "", /private|no-store/);
          assert.match(result.text, /Cliente sintético K3A3/i);
          assert.match(result.text, /Histórico profissional QA/i);
          assert.match(result.text, /65,00|6500/);
        }
      }));
      assert.ok(wave.every(item => item.status === "fulfilled"));
      const latency = quantiles(samples.slice(start).map(item => item.ms));
      slow = latency.p95 > 2000 ? slow + 1 : 0;
      assert.ok(slow < 2);
    }
    const own = samples.filter(item => item.phase === phase && item.label !== "control");
    output({ summary: phase, count: own.length, errors: own.filter(x => x.status !== 200).length,
      total_ms: quantiles(own.map(x => x.ms)), ttfb_ms: quantiles(own.map(x => x.ttfb)),
      decoded_bytes: quantiles(own.map(x => x.body_bytes_decoded)), encoded_bytes: quantiles(own.map(x => x.body_bytes_encoded)) });
  }
  await sleep(2500);
  for (const [bucket, rows] of Object.entries(telemetry)) {
    output({ telemetry: bucket, count: rows.length, cpu_ms: quantiles(rows.map(x => x.cpu_ms)), wall_ms: quantiles(rows.map(x => x.wall_ms)),
      memory_bytes: quantiles(rows.map(x => x.memory_bytes)) });
  }
  assert.ok(!stopped);
} catch (error) {
  output({ failed: phase, type: error.cause?.code ?? error.name, line: error.stack?.match(/k3a3-agenda-staging\.mjs:(\d+)/)?.[1] });
  process.exitCode = 1;
  if (activeCandidate) {
    try { activate(K3A3_OLD_VERSION); output({ rollback: "PASS" }); }
    catch { output({ rollback: "FAIL" }); }
  }
} finally {
  tail?.kill();
  lines?.close();
  try {
    if (shopCreated) data(await admin.from("barbershops").delete().eq("id", shop).eq("slug", cohort));
    for (const account of accounts) data(await admin.auth.admin.deleteUser(account));
    output({ cleanup: "PASS", worker_requests: hitCount });
  } catch {
    output({ cleanup: "FAIL", worker_requests: hitCount });
    process.exitCode = 1;
  }
}
