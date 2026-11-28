import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { setTimeout as pause } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";

const root = process.env.K3A_LOCAL_ROOT;
assert.match(root ?? "", /[\\/]lps-qa-k3a-7604190$/);
const sides = {
  source: { project: "lps-k3a-source-7604190", api: 59901, mail: 59904 },
  restore: { project: "lps-k3a-restore-7604190", api: 59911, mail: 59914 },
};
const supabaseCli = resolve("node_modules/supabase/dist/supabase.js");
const sqlOptions = ["psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-U", "supabase_admin", "-d", "postgres"];
const sha = (value) => createHash("sha256").update(value).digest("hex");
const suffix = randomUUID();
const archive = "/tmp/lps-k3a-database-" + suffix + ".dump";
const backup = join(root, "database-" + suffix + ".dump");
const origin = "http://127.0.0.1:59930";
const callback = origin + "/auth/callback";
const photoBucket = "barber-photos";
const logoBucket = "barbershop-logos";
const apiOptions = { auth: { persistSession: false, autoRefreshToken: false } };
let phase = "preflight";
const answer = (result) => {
  if (result.error) throw new Error("Supabase request failed", { cause: result.error });
  return result.data;
};
function execute(cmd, args, options = {}) {
  return execFileSync(cmd, args, { encoding: "utf8", timeout: 150000, windowsHide: true, stdio: ["pipe","pipe","pipe"], ...options }).trim();
}
function cli(args) {
  return execute(process.execPath, [supabaseCli, ...args]);
}
const container = (side, service = "db") => "supabase_" + service + "_" + side.project;
function toDb(side, args, input) {
  return execute("docker", ["exec", "-i", container(side), ...args], { input });
}
const sql = (side, text) => toDb(side, sqlOptions, text);
function checkPorts(side) {
  for (const [service, exposed, port] of [
    ["kong", "8000/tcp", side.api], ["db", "5432/tcp", side.api + 1], ["inbucket", "8025/tcp", side.mail],
  ]) assert.equal(execute("docker", ["port", container(side, service), exposed]), "127.0.0.1:" + port);
}
function clients(side, key) {
  const url = "http://127.0.0.1:" + side.api;
  const qaConfig = key ?? JSON.parse(cli(["status", "--workdir", join(root, side === sides.source ? "source" : "restore"), "-o", "json"]));
  assert.equal(new URL(qaConfig.API_URL).port, String(side.api));
  return { url, admin: createClient(url, qaConfig.SERVICE_ROLE_KEY, apiOptions),
    ordinary: () => createClient(url, qaConfig.ANON_KEY, apiOptions) };
}
const appSchemaFingerprint = (side) => sha(toDb(side, [
  "pg_dump", "-U", "supabase_admin", "-d", "postgres", "--schema-only", "--schema=public", "--schema=private",
]).split("\n").filter(line => !/^\\(?:un)?restrict /.test(line)).join("\n"));

async function bodyOfMail(side, subject, address, excluded = new Set()) {
  const base = "http://127.0.0.1:" + side.mail + "/api/v1/";
  for(let attempt=0;attempt<12;attempt++) {
    const messages = await fetch(base + "messages", {signal:AbortSignal.timeout(4000)}).then(r=>r.json());
    const found = messages.messages?.find(message=>message.Subject===subject &&
      message.To.some(({Address})=>Address===address) && !excluded.has(message.ID));
    if (found) {
      excluded.add(found.ID);
      return (await fetch(base + "message/" + found.ID, {signal:AbortSignal.timeout(4000)}).then(r=>r.json())).HTML;
    }
    await pause(200);
  }
  throw new Error("Expected template was not delivered to Mailpit");
}
async function verifyLink(html, expectedText, source) {
  const mailUrl = /href="([^"]+)"/i.exec(html)?.[1]?.replaceAll("&amp;", "&");
  assert.ok(mailUrl && html.includes(expectedText));
  const url = new URL(mailUrl);
  assert.ok(["localhost","127.0.0.1"].includes(url.hostname));
  assert.equal(url.port,String(source.api));
  assert.equal(url.pathname,"/auth/v1/verify");
  url.hostname = "127.0.0.1";
  const result = await fetch(url,{redirect:"manual",signal:AbortSignal.timeout(5000)});
  assert.ok([302,303,307].includes(result.status));
  const target = new URL(result.headers.get("location"));
  assert.equal(target.origin, origin);
  assert.equal(target.pathname, "/auth/callback");
  return new URLSearchParams(target.hash.slice(1));
}

try {
  const src = sides.source;
  checkPorts(src);
  const source = clients(src);
  const owner = source.ordinary();
  const stranger = source.ordinary();
  const member = { email: "k3a-owner-" + suffix + "@example.test", password: randomUUID() + "Qa!7" };
  const outside = { email: "k3a-other-" + suffix + "@example.test", password: randomUUID() + "Qa!7" };
  assert.equal(sql(src, "select count(*) from auth.users where email is null or email !~ '^k3a-(owner|other)-[a-f0-9-]{36}@example[.]test$'"), "0");
  const ledger = sql(src,"select version from supabase_migrations.schema_migrations order by version");
  assert.equal(ledger.split(/\r?\n/).length,37);

  phase = "mailpit";
  const signup = answer(await owner.auth.signUp({...member,options:{emailRedirectTo:callback}}));
  assert.ok(signup.user && !signup.session);
  assert.ok((await owner.auth.signInWithPassword(member)).error);
  const confirmation = await bodyOfMail(src,"Confirme sua conta no LPS Agenda",member.email);
  assert.match(confirmation,/sete dias grátis do plano Premium/);
  assert.doesNotMatch(confirmation,/168h|{{/);
  assert.ok((await verifyLink(confirmation,"Confirmar minha conta",src)).get("access_token"));
  assert.ok((await verifyLink(confirmation,"Confirmar minha conta",src)).has("error_code"));
  const customer = answer(await owner.auth.signInWithPassword(member)).user;
  const recoveries = new Set();
  answer(await owner.auth.resetPasswordForEmail(member.email,{redirectTo:callback}));
  const recovery = await bodyOfMail(src,"Redefina sua senha do LPS Agenda",member.email,recoveries);
  const active = await verifyLink(recovery,"Redefinir minha senha",src);
  assert.ok(active.get("access_token") && active.get("refresh_token"));
  answer(await owner.auth.setSession({access_token:active.get("access_token"),refresh_token:active.get("refresh_token")}));
  member.password = randomUUID() + "Qa!8";
  answer(await owner.auth.updateUser({password:member.password}));
  assert.ok((await verifyLink(recovery,"Redefinir minha senha",src)).has("error_code"));
  await pause(1200);
  answer(await owner.auth.resetPasswordForEmail(member.email,{redirectTo:callback}));
  const expired = await bodyOfMail(src,"Redefina sua senha do LPS Agenda",member.email,recoveries);
  assert.match(customer.id,/^[a-f0-9-]{36}$/);
  sql(src,`update auth.users set recovery_sent_at=now()-interval '2 hours' where id='${customer.id}';`);
  assert.ok((await verifyLink(expired,"Redefinir minha senha",src)).has("error_code"));
  console.log("PASS Mailpit rendered both official links, confirmed signup, recovered password, rejected reuse and expired recovery");

  phase = "populate_source";
  const actorId = answer(await owner.auth.signInWithPassword(member)).user.id;
  answer(await source.admin.auth.admin.createUser({...outside,email_confirm:true}));
  answer(await stranger.auth.signInWithPassword(outside));
  const shop = randomUUID(), barber = randomUUID(), service = randomUUID(), person = randomUUID();
  answer(await source.admin.from("barbershops").insert({id:shop,name:"Restauração K3-A",slug:"k3a-"+suffix}));
  answer(await source.admin.from("barbershop_members").insert({barbershop_id:shop,user_id:actorId,role:"owner"}));
  answer(await source.admin.from("barbers").insert({id:barber,barbershop_id:shop,name:"Profissional QA"}));
  answer(await source.admin.from("services").insert({id:service,barbershop_id:shop,name:"Serviço QA",duration_minutes:30,price_cents:5800}));
  answer(await source.admin.from("barber_services").insert({barbershop_id:shop,barber_id:barber,service_id:service}));
  answer(await source.admin.from("customers").insert({id:person,barbershop_id:shop,full_name:"Cliente QA"}));
  const date = new Date(Date.now()+172_800_000);
  date.setUTCHours(14,0,0,0);
  const weekday = date.getUTCDay();
  answer(await source.admin.from("business_hours").insert({barbershop_id:shop,weekday,opens_at:"08:00",closes_at:"17:00"}));
  answer(await source.admin.from("barber_working_hours").insert({barbershop_id:shop,barber_id:barber,weekday,starts_at:"08:00",ends_at:"17:00"}));
  const record = answer(await owner.from("appointments").insert({barbershop_id:shop,barber_id:barber,service_id:service,customer_id:person,
    starts_at:date.toISOString(),ends_at:new Date(+date+1_800_000).toISOString(),price_cents:9}).select("id,price_cents").single());
  assert.equal(record.price_cents,5800);

  phase = "storage_export";
  const original = await readFile("public/brand/lps.webp");
  const objects = [[logoBucket,shop+"/"+randomUUID()+".webp"],[photoBucket,shop+"/"+barber+"/"+randomUUID()+".webp"]];
  const manifest = [];
  for (const [bucket,key] of objects) {
    answer(await source.admin.storage.from(bucket).upload(key,original,{contentType:"image/webp"}));
    const downloaded = Buffer.from(await answer(await source.admin.storage.from(bucket).download(key)).arrayBuffer());
    assert.equal(sha(downloaded),sha(original));
    await writeFile(join(root,bucket+"-"+suffix+".webp"),downloaded,{mode:0o600});
    manifest.push({bucket,key,bytes:downloaded.length,sha256:sha(downloaded)});
  }
  answer(await owner.rpc("replace_barbershop_logo",{p_barbershop_id:shop,p_expected_object:null,p_replacement_object:objects[0][1]}));
  assert.equal(answer(await source.admin.rpc("replace_barber_photo",{actor:actorId,shop,professional:barber,previous:null,replacement:objects[1][1]})),true);
  const shape = appSchemaFingerprint(src);
  const tables = ["auth.users","auth.identities","public.profiles","public.barbershops","public.barbershop_members",
    "public.barbers","public.services","public.barber_services","public.customers","public.appointments",
    "public.business_hours","public.barber_working_hours","public.audit_logs"];
  phase = "backup";
  const began = performance.now();
  toDb(src,["pg_dump","-U","supabase_admin","-d","postgres","-Fc","--data-only",...tables.map(t=>"--table="+t),"-f",archive]);
  execute("docker",["cp",container(src)+":"+archive,backup]);
  const backupMs = Math.round(performance.now()-began);
  const dumpHash = sha(await readFile(backup));
  console.log("PASS exported PostgreSQL data and Auth identities, plus two separately hashed Storage objects");

  phase = "isolated_restore_stack";
  const names = ["kong","inbucket","db","storage","rest","auth"].map(service=>container(src,service));
  execute("docker",["stop",...names]);
  const destination = sides.restore;
  execute(process.execPath, [resolve("tests/integration/k3a-restore-loopback.mjs"), "restore"]);
  checkPorts(destination);
  execute("docker", ["restart", ...["auth", "storage", "rest"].map(service => container(destination, service))]);
  const restored = clients(destination);
  assert.equal(sql(destination,"select version from supabase_migrations.schema_migrations order by version"),ledger);
  assert.equal(appSchemaFingerprint(destination),shape);
  assert.equal(sql(destination,"select count(*) from auth.users"),"0");

  phase = "restore_data";
  const restoreStart = performance.now();
  assert.equal(sha(await readFile(backup)),dumpHash);
  execute("docker",["cp",backup,container(destination)+":"+archive]);
  toDb(destination,["pg_restore","-U","supabase_admin","--data-only","--disable-triggers","--exit-on-error","--single-transaction","-d","postgres",archive]);
  const restoreMs = Math.round(performance.now()-restoreStart);
  assert.equal(sql(destination,`select count(*) from public.appointments a join public.customers c on c.id=a.customer_id
    join public.barbers b on b.id=a.barber_id join public.services s on s.id=a.service_id
    where a.id='${record.id}' and a.barbershop_id=c.barbershop_id and c.barbershop_id=b.barbershop_id
      and b.barbershop_id=s.barbershop_id;`),"1");
  assert.equal(sql(destination,"select count(*) from auth.sessions"),"0");

  phase = "restored_auth_and_rls";
  const restoredOwner = restored.ordinary(), restoredOther = restored.ordinary();
  // PostgREST and GoTrue may need a moment after the local container restart.
  const health = restored.url + "/auth/v1/health";
  for (let attempt = 0; attempt < 20; attempt++) {
    const status = await fetch(health, { signal: AbortSignal.timeout(2000) }).catch(() => null);
    if (status?.ok || status?.status === 401) break;
    await pause(500);
  }
  assert.equal(answer(await restoredOwner.auth.signInWithPassword(member)).user.id,actorId);
  answer(await restoredOther.auth.signInWithPassword(outside));
  const kept = answer(await restoredOwner.from("appointments").select("id,price_cents,created_by").eq("id",record.id).single());
  assert.deepEqual(kept,{id:record.id,price_cents:5800,created_by:actorId});
  assert.deepEqual(answer(await restoredOther.from("appointments").select("id").eq("id",record.id)),[]);
  assert.equal((await restored.ordinary().from("appointments").select("id")).error?.code,"42501");
  assert.equal((await restoredOwner.rpc("finance_capability")).error?.code,"42501");
  assert.equal(answer(await restored.ordinary().rpc("automatic_premium_trial_available")),false);

  phase = "restored_storage";
  for(const {bucket,key,bytes,sha256} of manifest) {
    const data = await readFile(join(root,bucket+"-"+suffix+".webp"));
    assert.equal(sha(data),sha256);
    answer(await restored.admin.storage.from(bucket).upload(key,data,{contentType:"image/webp",upsert:false}));
    const body = await answer(await restoredOwner.storage.from(bucket).download(key)).arrayBuffer();
    assert.equal(body.byteLength,bytes);
    assert.equal(sha(Buffer.from(body)),sha256);
    if(bucket===photoBucket) {
      assert.ok((await restoredOther.storage.from(bucket).download(key)).error);
      assert.ok((await restored.ordinary().storage.from(bucket).download(key)).error);
    } else {
      const publicUrl=restored.admin.storage.from(bucket).getPublicUrl(key).data.publicUrl;
      assert.equal(sha(Buffer.from(await fetch(publicUrl).then(r=>r.arrayBuffer()))),sha256);
    }
    console.log("PASS restored "+bucket+" "+bytes+" bytes sha256="+sha256);
  }
  assert.equal(answer(await restoredOwner.from("barbershops").select("logo_url").eq("id",shop).single()).logo_url,objects[0][1]);
  assert.equal(answer(await restoredOwner.from("barbers").select("avatar_url").eq("id",barber).single()).avatar_url,objects[1][1]);
  console.log("PASS independent loopback destination, 37 migrations, schema/RLS/RPC equivalence, real Auth re-login, historical appointment and media privacy");
  console.log(JSON.stringify({backup_ms:backupMs,restore_ms:restoreMs,synthetic_dump_sha256:dumpHash}));
} catch (error) {
  const line = error.stack?.match(/k3a-restore-local\.mjs:(\d+)/)?.[1];
  console.log("FAIL "+phase+" "+(error.cause?.code ?? error.name)+(line?" at "+line:""));
  process.exitCode=1;
}
