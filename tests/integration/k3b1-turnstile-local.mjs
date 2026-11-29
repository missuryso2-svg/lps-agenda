import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import http from "node:http";
import { setTimeout as pause } from "node:timers/promises";

const stack = "lps-k3a-source-7604190";
const api = "http://127.0.0.1:59923";
const mailpit = "http://127.0.0.1:59904/api/v1/messages";
const password = randomUUID() + "Qa!7";
const email = "captcha-" + randomUUID() + "@example.test";
const unknownEmail = "captcha-" + randomUUID() + "@example.test";
const dummyToken = "XXXX.DUMMY.TOKEN.XXXX";
const paths = ["/signup", "/token?grant_type=password", "/recover"];

function docker(method, path, body) {
  return new Promise((resolve, reject) => {
    const json = body && JSON.stringify(body);
    const request = http.request({
      socketPath: "\\\\.\\pipe\\dockerDesktopLinuxEngine", method, path,
      headers: json ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(json) } : {},
    }, response => {
      let data = "";
      response.on("data", chunk => { data += chunk; });
      response.on("end", () => {
        if (response.statusCode >= 400) reject(new Error("Docker status " + response.statusCode));
        else resolve(data ? JSON.parse(data) : undefined);
      });
    });
    request.on("error", reject);
    request.setTimeout(15_000, () => request.destroy(new Error("Docker timeout")));
    request.end(json);
  });
}

async function auth(path, token, destination = email) {
  const payload = path === "/recover" ? { email: destination } : { email: destination, password };
  if (token) payload.gotrue_meta_security = { captcha_token: token };
  const response = await fetch(api + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });
  return { status: response.status, body: await response.json() };
}

function expectResult(name, result, status, code = undefined) {
  const actualCode = result.body.error_code ?? result.body.code;
  console.log(JSON.stringify({ check: name, status: result.status, code: actualCode }));
  assert.equal(result.status, status, name);
  if (code) assert.equal(actualCode, code, name);
}

async function withAuth(mode, cooldown, test) {
  const original = await docker("GET", "/containers/supabase_auth_" + stack + "/json");
  const db = await docker("GET", "/containers/supabase_db_" + stack + "/json");
  const mail = await docker("GET", "/containers/supabase_inbucket_" + stack + "/json");
  const environment = new Map(original.Config.Env.map(pair => {
    const equals = pair.indexOf("=");
    return [pair.slice(0, equals), pair.slice(equals + 1)];
  }));
  assert.equal(new URL(environment.get("GOTRUE_DB_DATABASE_URL")).hostname, "supabase_db_" + stack);
  assert.equal(environment.get("GOTRUE_SMTP_HOST"), "supabase_inbucket_" + stack);
  assert.equal(environment.get("GOTRUE_SMTP_PORT"), "1025");
  assert.equal(environment.get("GOTRUE_API_PORT"), "9999");
  assert.equal(mail.HostConfig.PortBindings["8025/tcp"][0].HostIp, "127.0.0.1");
  assert.equal(mail.HostConfig.PortBindings["8025/tcp"][0].HostPort, "59904");
  const networks = Object.keys(original.NetworkSettings.Networks);
  assert.deepEqual(networks, ["lps-k3a-local-restore"]);
  assert.ok(db.NetworkSettings.Networks[networks[0]] && mail.NetworkSettings.Networks[networks[0]]);
  for (const name of environment.keys()) {
    if (name.startsWith("GOTRUE_HOOK_") || /^GOTRUE_MAILER_TEMPLATES_/.test(name)) environment.delete(name);
  }
  for (const [key, value] of Object.entries({
    API_EXTERNAL_URL: api,
    GOTRUE_SITE_URL: api,
    GOTRUE_URI_ALLOW_LIST: api,
    GOTRUE_DISABLE_SIGNUP: "false",
    GOTRUE_MAILER_AUTOCONFIRM: "true",
    GOTRUE_SMTP_MAX_FREQUENCY: cooldown,
    GOTRUE_RATE_LIMIT_EMAIL_SENT: "100",
    GOTRUE_SECURITY_CAPTCHA_ENABLED: "true",
    GOTRUE_SECURITY_CAPTCHA_PROVIDER: "turnstile",
    GOTRUE_SECURITY_CAPTCHA_SECRET: mode + "x" + "0".repeat(31) + "AA",
    GOTRUE_LOG_LEVEL: "error",
  })) environment.set(key, value);
  const { Id: id } = await docker("POST", "/containers/create?name=lps-k3b1-captcha-qa-" + randomUUID(), {
    Image: original.Config.Image,
    Env: [...environment].map(([key, value]) => key + "=" + value),
    HostConfig: { PortBindings: { "9999/tcp": [{ HostIp: "127.0.0.1", HostPort: "59923" }] } },
    NetworkingConfig: { EndpointsConfig: { [networks[0]]: {} } },
  });
  try {
    await docker("POST", "/containers/" + id + "/start");
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(api + "/health", { signal: AbortSignal.timeout(2000) }).catch(() => null);
      if (response?.ok) break;
      if (attempt === 29) throw new Error("QA Auth did not become healthy");
      await pause(400);
    }
    await test();
  } finally {
    await docker("DELETE", "/containers/" + id + "?force=true");
  }
}

async function countMessages() {
  const result = await fetch(mailpit, { signal: AbortSignal.timeout(3500) });
  assert.ok(result.ok);
  const { messages } = await result.json();
  return messages.filter(message => message.To.some(({ Address }) => [email, unknownEmail].includes(Address))).length;
}

try {
  const before = await countMessages();
  await withAuth(1, "1ms", async () => {
    for (const path of paths) {
      expectResult(path + " missing", await auth(path), 400, "captcha_failed");
    }
    assert.equal(await countMessages(), before);
    expectResult("signup valid", await auth("/signup", dummyToken), 200);
    const login = await auth(paths[1], dummyToken);
    expectResult("login valid", login, 200);
    assert.ok(login.body.access_token);
    const known = await auth("/recover", dummyToken);
    const unknown = await auth("/recover", dummyToken, unknownEmail);
    expectResult("recovery known", known, 200);
    expectResult("recovery unknown", unknown, 200);
    assert.deepEqual(known.body, unknown.body);
    assert.equal(await countMessages(), before + 1);
  });
  await withAuth(2, "1ms", async () => {
    for (const path of paths) expectResult(path + " invalid response", await auth(path, dummyToken), 400, "captcha_failed");
    assert.equal(await countMessages(), before + 1);
  });
  await withAuth(3, "1ms", async () => {
    for (const path of paths) expectResult(path + " duplicate response", await auth(path, dummyToken), 400, "captcha_failed");
    assert.equal(await countMessages(), before + 1);
  });
  await withAuth(1, "1h", async () => {
    // The valid recovery in the first run already set the per-recipient timestamp.
    expectResult("recovery repeated during cooldown", await auth("/recover", dummyToken), 429, "over_email_send_rate_limit");
    assert.equal(await countMessages(), before + 1);
  });
  console.log("PASS loopback GoTrue Turnstile, neutral recovery, Mailpit delivery and recovery cooldown");
} finally {
  const deleted = execFileSync("docker", ["exec", "supabase_db_" + stack, "psql", "-U", "supabase_admin",
    "-d", "postgres", "-XqAt", "-v", "ON_ERROR_STOP=1", "-c",
    "WITH removed AS (DELETE FROM auth.users WHERE email = '" + email + "' RETURNING id) SELECT count(*) FROM removed"],
  { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" }).trim();
  console.log("QA auth rows removed=" + deleted);
}
