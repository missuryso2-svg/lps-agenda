import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, realpath, rename, stat } from "node:fs/promises";
import { spawn, execFileSync } from "node:child_process";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { Readable, Transform, Writable } from "node:stream";
import { pipeline } from "node:stream/promises";

const env = process.env;
const pgEnv = { ...env };
delete pgEnv.LPS_BACKUP_KEY_BASE64;
delete pgEnv.LPS_BACKUP_STORAGE_KEY;
const key = Buffer.from(env.LPS_BACKUP_KEY_BASE64 ?? "", "base64");
const production = "nphxqqbiyudoxntfmiur";
const qaDb = "supabase_db_lps-k3a-source-7604190";
const inventorySql = `
  select coalesce(json_agg(o order by o.bucket_id, o.name), '[]') from (
    select bucket_id, name, version, updated_at, metadata->>'size' as size,
           metadata->>'mimetype' as content_type from storage.objects
  ) o`;
const cipherType = "aes-256-gcm";
const format = "lps-backup-v1";
let phase = "guardas";
let diagnostic;

function ensure(condition, reason) {
  if (!condition) throw new Error(reason);
}

function pgCommand(program, args) {
  if (env.LPS_BACKUP_QA === "1") {
    return ["docker", ["exec", qaDb, program, "-U", "supabase_admin", "-d", "dbname=postgres", ...args]];
  }
  return [program, ["--no-password", ...args]];
}

function pgRead(sql) {
  const [command, args] = pgCommand("psql", ["-XAtq", "-v", "ON_ERROR_STOP=1", "-c", sql]);
  return execFileSync(command, args, { encoding: "utf8", env: pgEnv, stdio: ["ignore", "pipe", "pipe"],
    timeout: 60_000, maxBuffer: 32 * 1024 * 1024, windowsHide: true }).trim();
}

async function encrypt(dir, name, input) {
  const iv = randomBytes(12);
  const cipher = createCipheriv(cipherType, key, iv);
  cipher.setAAD(Buffer.from(format + ":" + name));
  const digest = createHash("sha256");
  let bytes = 0;
  const measure = new Transform({
    transform(chunk, encoding, done) {
      digest.update(chunk);
      bytes += chunk.length;
      done(null, chunk);
    },
  });

  const path = join(dir, name + ".enc");
  async function* envelope(ciphertext) {
    yield iv;
    yield* ciphertext;
    yield cipher.getAuthTag();
  }
  await pipeline(input, measure, cipher, envelope, createWriteStream(path, { flags: "wx", mode: 0o600 }));
  return { name, bytes, sha256: digest.digest("hex") };
}

async function dump(dir, name, program, args) {
  const [command, params] = pgCommand(program, args);
  const child = spawn(command, params, { windowsHide: true, env: pgEnv, stdio: ["ignore", "pipe", "pipe"],
    timeout: 1_800_000 });
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", chunk => {
    stderr = (stderr + chunk).slice(-8192);
  });
  const completion = new Promise((resolve, reject) => {
    child.once("error", error => {
      diagnostic = error.code === "ENOENT" ? "client_not_found" : "client_start_failed";
      reject(error);
    });
    child.once("close", code => {
      if (code === 0) return resolve();
      const categories = [
        ["authentication", /password authentication failed|28P01/i],
        ["tls", /certificate|SSL error/i],
        ["permission", /permission denied|must be owner/i],
        ["statement_timeout", /canceling statement|lock timeout/i],
        ["connection", /timed out|terminating connection|could not connect|server closed the connection/i],
        ["version", /server version mismatch|aborting because of server version/i],
      ];
      diagnostic = categories.find(([, pattern]) => pattern.test(stderr))?.[0] ?? "client_exit";
      reject(new Error("pg export failed"));
    });
  });
  try {
    const [entry] = await Promise.all([encrypt(dir, name, child.stdout), completion]);
    ensure(entry.bytes > 0, "empty database export");
    return entry;
  } finally {
    if (child.exitCode === null) child.kill();
  }
}

async function decrypt(dir, name, output) {
  ensure(/^(database[.]dump|roles[.]sql|recovery[.]json|manifest[.]json|object-[0-9]{8})$/.test(name), "invalid backup member");
  const path = join(dir, name + ".enc");
  const { size } = await stat(path);
  ensure(size >= 28, "truncated encrypted member");
  const parts = async (start, end) => {
    const chunks = [];
    for await (const chunk of createReadStream(path, { start, end })) chunks.push(chunk);
    return Buffer.concat(chunks);
  };
  const iv = await parts(0, 11);
  const tag = await parts(size - 16, size - 1);
  const decipher = createDecipheriv(cipherType, key, iv);
  decipher.setAAD(Buffer.from(format + ":" + name));
  decipher.setAuthTag(tag);
  const ciphertext = size === 28 ? Readable.from([]) : createReadStream(path, { start: 12, end: size - 17 });
  await pipeline(ciphertext, decipher, output);
}

async function verify(dir) {
  const chunks = [];
  await decrypt(dir, "manifest.json", new Writable({ write(chunk, _encoding, done) { chunks.push(chunk); done(); } }));
  const manifest = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  ensure(manifest.format === format && Array.isArray(manifest.files), "invalid manifest");
  const names = manifest.files.map(file => file.name);
  ensure(new Set(names).size === names.length &&
    ["database.dump", "roles.sql", "recovery.json"].every(name => names.includes(name)), "incomplete manifest");
  for (const file of manifest.files) {
    const hash = createHash("sha256");
    let bytes = 0;
    await decrypt(dir, file.name, new Writable({
      write(chunk, _encoding, done) { hash.update(chunk); bytes += chunk.length; done(); },
    }));
    ensure(bytes === file.bytes && hash.digest("hex") === file.sha256, "manifest digest mismatch");
  }
  return manifest;
}

async function outsideRepository(directory) {
  const root = await realpath(directory);
  const repo = await realpath(resolve(import.meta.dirname, "../.."));
  const location = relative(repo, root);
  ensure(location === ".." || location.startsWith(".." + sep) || isAbsolute(location), "destination must be outside repository");
  return root;
}

async function backup(destination, recoveryPath) {
  const qa = env.LPS_BACKUP_QA === "1";
  const expected = qa ? "http://127.0.0.1:59901" : "https://" + production + ".supabase.co";
  ensure(env.LPS_BACKUP_SUPABASE_URL === expected && env.LPS_BACKUP_STORAGE_KEY, "unexpected Storage source");
  const root = await outsideRepository(destination);
  if (!qa) {
    const direct = env.PGHOST === "db." + production + ".supabase.co" && env.PGUSER === "postgres";
    const pooled = /^aws-[a-z0-9-]+[.]pooler[.]supabase[.]com$/.test(env.PGHOST ?? "") && env.PGUSER === "postgres." + production;
    ensure((direct || pooled) && env.PGPORT === "5432" && env.PGDATABASE === "postgres" &&
      env.PGSSLMODE === "verify-full" && env.PGSSLROOTCERT && env.LPS_BACKUP_DESTINATION_APPROVED === "1", "database source or destination not authorized");
    ensure(!env.PGSERVICE && !env.PGSERVICEFILE && !env.PGHOSTADDR &&
      !env.PGOPTIONS, "unexpected PostgreSQL routing override");
  }
  const startedAt = new Date().toISOString();
  const id = startedAt.replace(/[:.]/g, "-") + "-" + randomUUID();
  const work = join(root, ".incomplete-" + id);
  const recovery = await readFile(recoveryPath);
  ensure(recovery.length > 1 && recovery.length < 1024 * 1024, "invalid recovery config");
  ensure(JSON.parse(recovery).source === expected, "recovery configuration belongs to another project");
  await mkdir(work, { mode: 0o700 });
  phase = "database";
  const before = pgRead(inventorySql);
  const files = [];
  phase = "database_dump";
  files.push(await dump(work, "database.dump", "pg_dump", ["--format=custom",
      "--exclude-table-data=storage.objects", "--exclude-table-data=storage.prefixes",
      "--exclude-table-data=auth.sessions", "--exclude-table-data=auth.refresh_tokens",
      "--exclude-table-data=auth.mfa_amr_claims", "--exclude-table-data=auth.one_time_tokens",
      "--exclude-table-data=auth.flow_state", "--exclude-table-data=auth.mfa_challenges",
      "--exclude-table-data=auth.mfa_factors"]));
  phase = "database_roles";
  files.push(await dump(work, "roles.sql", "pg_dumpall", ["--roles-only", "--no-role-passwords"]));
  phase = "recovery_metadata";
  files.push(await encrypt(work, "recovery.json", Readable.from([recovery])));

  phase = "storage";
  const objects = JSON.parse(before);
  for (const [index, object] of objects.entries()) {
    const path = [object.bucket_id, ...object.name.split("/")];
    ensure(path.every(part => part && part !== "." && part !== ".."), "unsupported Storage key");
    const location = "/storage/v1/object/authenticated/" + path.map(encodeURIComponent).join("/");
    const response = await fetch(expected + location, {
      headers: { apikey: env.LPS_BACKUP_STORAGE_KEY, authorization: "Bearer " + env.LPS_BACKUP_STORAGE_KEY },
      redirect: "error", signal: AbortSignal.timeout(60_000),
    });
    ensure(response.ok && response.body, "Storage object export failed");
    const entry = await encrypt(work, "object-" + String(index).padStart(8, "0"), Readable.fromWeb(response.body));
    if (object.size !== null) ensure(Number(object.size) === entry.bytes, "Storage object length mismatch");
    files.push({ ...entry, object });
  }
  ensure(pgRead(inventorySql) === before, "Storage changed during export");
  phase = "verification";
  await encrypt(work, "manifest.json", Readable.from([JSON.stringify({ format, startedAt, source: expected, files })]));
  await verify(work);
  await rename(work, join(root, id));
  console.log(JSON.stringify({ backup: "verified", files: files.length, storage_objects: objects.length, startedAt }));
}

try {
  ensure(key.length === 32, "32-byte backup key required");
  const [mode, path, name, destination] = process.argv.slice(2);
  ensure(path && isAbsolute(path), "absolute directory required");
  if (mode === "backup") {
    ensure(name && isAbsolute(name), "absolute recovery config path required");
    await backup(path, name);
  } else if (mode === "verify") {
    phase = "verification";
    const manifest = await verify(path);
    console.log(JSON.stringify({ verification: "passed", files: manifest.files.length }));
  } else if (mode === "extract") {
    phase = "extraction";
    ensure(destination && isAbsolute(destination), "absolute isolated restore file required");
    await outsideRepository(dirname(destination));
    await verify(path);
    await decrypt(path, name, createWriteStream(destination, { flags: "wx", mode: 0o600 }));
    console.log(JSON.stringify({ extraction: "verified", member: name }));
  } else {
    throw new Error("unknown backup mode");
  }
} catch {
  console.error(JSON.stringify({ status: "failed", phase, diagnostic }));
  process.exitCode = 1;
}
