import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { cp, mkdir, open, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { performance } from "node:perf_hooks";

const qa = resolve(tmpdir(), "lps-qa-k3a-7604190/source");
const source = "supabase_db_lps-k3a-source-7604190";
const suffix = randomUUID().replaceAll("-", "");
const db = "k3b1_restore_" + suffix;
const root = join(tmpdir(), "lps-k3b1-synthetic-" + suffix);
const runner = resolve("scripts/ops/supabase-free-backup.mjs");
const cfg = join(root, "recovery-config.json");
const original = "http://127.0.0.1:59901";
const backupKey = randomBytes(32).toString("base64");
let stage = "preflight";

function exec(program, args, options = {}) {
  return execFileSync(program, args, { encoding: "utf8", timeout: 150_000,
    stdio: ["ignore", "pipe", "pipe"], windowsHide: true, ...options }).trim();
}
const docker = (...args) => exec("docker", args);
const sql = (dbName, query) => docker("exec", source, "psql", "-XAtq", "-v", "ON_ERROR_STOP=1", "-U", "supabase_admin", "-d", dbName, "-c", query);
const run = (environment, ...args) => exec(process.execPath, [runner, ...args], { env: environment });

try {
  assert.equal(docker("port", source, "5432/tcp"), "127.0.0.1:59902");
  assert.equal(docker("port", "supabase_kong_lps-k3a-source-7604190", "8000/tcp"), "127.0.0.1:59901");
  assert.equal(sql("postgres", "select count(*) from auth.users where email is null or email not like '%@example.test'"), "0");
  const local = JSON.parse(exec(process.execPath, [resolve("node_modules/supabase/dist/supabase.js"),
    "status", "--workdir", qa, "-o", "json"]));
  assert.equal(new URL(local.API_URL).port, "59901");
  const env = { ...process.env, LPS_BACKUP_QA: "1", LPS_BACKUP_KEY_BASE64: backupKey,
    LPS_BACKUP_SUPABASE_URL: original, LPS_BACKUP_STORAGE_KEY: local.SERVICE_ROLE_KEY };
  await mkdir(root, { mode: 0o700 });
  await writeFile(cfg, JSON.stringify({ source: original, synthetic: true, restore_sessions: false }), { mode: 0o600 });
  const started = performance.now();
  stage = "backup";
  console.log(run(env, "backup", root, cfg));
  const sets = (await readdir(root, { withFileTypes: true })).filter(entry => entry.isDirectory() && !entry.name.startsWith("."));
  assert.equal(sets.length, 1);
  const set = join(root, sets[0].name);
  console.log(run(env, "verify", set));
  const duration = Math.round(performance.now() - started);

  stage = "tamper";
  const invalid = join(root, "tampered-set");
  await cp(set, invalid, { recursive: true, errorOnExist: true });
  const altered = await open(join(invalid, "database.dump.enc"), "r+");
  try {
    const byte = Buffer.alloc(1);
    await altered.read(byte, 0, 1, 20);
    byte[0] ^= 1;
    await altered.write(byte, 0, 1, 20);
  } finally {
    await altered.close();
  }
  assert.throws(() => run(env, "verify", invalid));
  assert.throws(() => run({ ...env, LPS_BACKUP_KEY_BASE64: randomBytes(32).toString("base64") }, "verify", set));
  assert.throws(() => run({ ...env, LPS_BACKUP_SUPABASE_URL: "https://example.test" }, "backup", root, cfg));
  console.log("PASS cipher authentication rejects modified data, wrong key and wrong source");

  stage = "isolated_restore";
  const startRestore = performance.now();
  const archive = join(root, "synthetic.dump");
  console.log(run(env, "extract", set, "database.dump", archive));
  const containerArchive = "/tmp/" + db + ".dump";
  docker("cp", archive, source + ":" + containerArchive);
  docker("exec", source, "createdb", "-U", "supabase_admin", "-T", "template0", db);
  const catalog = "select count(*) from auth.identities; select count(*) from public.appointments; " +
    "select count(*) from supabase_migrations.schema_migrations; " +
    "select count(*) from pg_policies where schemaname in ('public','storage'); " +
    "select count(*) from pg_proc where pronamespace='private'::regnamespace; " +
    "select count(*) from information_schema.role_table_grants where table_schema='public';";
  docker("exec", source, "pg_restore", "-U", "supabase_admin", "--exit-on-error", "--single-transaction", "-d", db, containerArchive);
  assert.equal(sql(db, catalog), sql("postgres", catalog));
  assert.equal(sql(db, "select count(*) from auth.sessions; select count(*) from auth.mfa_factors; select count(*) from storage.objects"), "0\n0\n0");
  docker("exec", source, "dropdb", "-U", "supabase_admin", db);
  console.log(JSON.stringify({ recovery: "passed", backup_ms: duration, database_restore_ms: Math.round(performance.now() - startRestore) }));
} catch (error) {
  const line = error.stack?.match(/k3b1-backup-local\.mjs:(\d+)/)?.[1];
  console.error(JSON.stringify({ failed: stage, line, exit: error.status ?? null }));
  process.exitCode = 1;
}
