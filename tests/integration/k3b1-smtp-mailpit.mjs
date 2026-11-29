import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as pause } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";

const pg = "supabase_db_lps-k3a-source-7604190";
const api = "http://127.0.0.1:59901";
const mail = "http://127.0.0.1:59904/api/v1/";
const callback = "http://127.0.0.1:59930/auth/callback";
const cfgPath = join(tmpdir(), "lps-qa-k3a-7604190", "source");
const resend = process.argv.includes("--resend");
const recipient = process.env.LPS_SMTP_QA_RECIPIENT?.trim().toLowerCase();
const creds = { email: resend ? recipient : "smtp-qa-" + randomUUID() + "@example.test", password: randomUUID() + "Qa!7" };
if (resend) {
  assert.match(recipient ?? "", /^[^@\s]+@[^@\s]+\.[^@\s]+$/);
  assert.ok(process.env.LPS_QA_RESEND_SMTP_KEY, "Restricted SMTP credential required");
}
let admin, authId, phase = "preflight";

function execute(command, args) {
  return execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 15_000,
    windowsHide: true }).trim();
}

function sql(statement) {
  return execute("docker", ["exec", pg, "psql", "-U", "supabase_admin", "-XqAt", "-v", "ON_ERROR_STOP=1", "-d", "postgres", "-c", statement]);
}

function data(result) {
  if (result.error) throw new Error("Local Auth returned an error", { cause: result.error });
  return result.data;
}
const seen = new Set();
async function template(subject, transportCheck = false) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const list = await (await fetch(mail + "messages", { signal: AbortSignal.timeout(3500) })).json();
    const found = list.messages?.find(msg => msg.Subject === subject && !seen.has(msg.ID) &&
      msg.To.some(({ Address }) => Address === creds.email));
    if (found) {
      seen.add(found.ID);
      if (resend && transportCheck) {
        const output = execute("python", [resolve("scripts/ops/resend-smtp-qa.py"), "--mailpit-id", found.ID]);
        const checks = output.split(/\r?\n/).map(line => JSON.parse(line));
        assert.ok(checks.some(row => row.certificate_verified && row.transport === "STARTTLS"));
        assert.ok(checks.some(row => row.provider_accepted === subject));
        console.log(JSON.stringify({ resend_authenticated_acceptance: subject }));
      }
      return (await (await fetch(mail + "message/" + found.ID, { signal: AbortSignal.timeout(3500) })).json()).HTML;
    }
    await pause(300);
  }
  throw new Error("Local SMTP message missing");
}

async function consume(html, label) {
  assert.ok(html.includes(label));
  const destination = /href="([^"]+)"/i.exec(html)?.[1]?.replaceAll("&amp;", "&");
  const url = new URL(destination);
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
  assert.equal(url.port, "59901");
  assert.equal(url.pathname, "/auth/v1/verify");
  url.hostname = "127.0.0.1";
  const verified = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(4000) });
  assert.ok([302, 303, 307].includes(verified.status));
  const redirect = new URL(verified.headers.get("location"));
  assert.equal(redirect.origin + redirect.pathname, callback);
  return new URLSearchParams(redirect.hash.slice(1));
}

try {
  for (const [service, listener, port] of [["kong", "8000/tcp", "59901"], ["inbucket", "8025/tcp", "59904"]]) {
    assert.equal(execute("docker", ["port", "supabase_" + service + "_lps-k3a-source-7604190", listener]), "127.0.0.1:" + port);
  }
  const settings = JSON.parse(execute(process.execPath, [resolve("node_modules/supabase/dist/supabase.js"),
    "status", "--workdir", cfgPath, "-o", "json"]));
  assert.equal(new URL(settings.API_URL).port, "59901");
  const opts = { auth: { persistSession: false, autoRefreshToken: false } };
  admin = createClient(api, settings.SERVICE_ROLE_KEY, opts);
  const client = createClient(api, settings.ANON_KEY, opts);

  phase = "signup";
  const signup = data(await client.auth.signUp({ ...creds, options: { emailRedirectTo: callback } }));
  authId = signup.user?.id;
  assert.match(authId ?? "", /^[a-f0-9-]{36}$/);
  assert.equal(signup.session, null);
  assert.ok((await client.auth.signInWithPassword(creds)).error);
  const confirm = await template("Confirme sua conta no LPS Agenda", true);
  assert.ok((await consume(confirm, "Confirmar minha conta")).has("access_token"));
  assert.equal((await consume(confirm, "Confirmar minha conta")).get("error_code"), "otp_expired");
  assert.equal(data(await client.auth.signInWithPassword(creds)).user.id, authId);
  console.log("PASS local SMTP confirmation delivered, correct callback and single use");

  phase = "recovery";
  data(await client.auth.resetPasswordForEmail(creds.email, { redirectTo: callback }));
  const reset = await template("Redefina sua senha do LPS Agenda", true);
  const verified = await consume(reset, "Redefinir minha senha");
  const access_token = verified.get("access_token"), refresh_token = verified.get("refresh_token");
  assert.ok(access_token && refresh_token);
  data(await client.auth.setSession({ access_token, refresh_token }));
  creds.password = randomUUID() + "Qa!9";
  data(await client.auth.updateUser({ password: creds.password }));
  assert.equal((await consume(reset, "Redefinir minha senha")).get("error_code"), "otp_expired");
  assert.equal(data(await client.auth.signInWithPassword(creds)).user.id, authId);
  await pause(1250);
  data(await client.auth.resetPasswordForEmail(creds.email, { redirectTo: callback }));
  const expired = await template("Redefina sua senha do LPS Agenda");
  sql("update auth.users set recovery_sent_at=now()-interval '2 hours' where id='" + authId + "'");
  assert.equal((await consume(expired, "Redefinir minha senha")).get("error_code"), "otp_expired");
  console.log("PASS local SMTP recovery delivered, password changed, reuse and expiry rejected");
} catch (error) {
  const line = error.stack?.match(/k3b1-smtp-mailpit\.mjs:(\d+)/)?.[1];
  console.error(JSON.stringify({ failed: phase, type: error.cause?.code ?? error.name, line }));
  process.exitCode = 1;
} finally {
  if (authId) {
    const result = await admin.auth.admin.deleteUser(authId);
    if (result.error) process.exitCode = 1;
    else console.log("PASS synthetic account removed");
  }
}
