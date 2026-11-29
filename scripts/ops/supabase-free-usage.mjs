import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const cli = resolve(import.meta.dirname, "../../node_modules/supabase/dist/supabase.js");
const projects = { production: "nphxqqbiyudoxntfmiur", staging: "kffhoimijhsddodqxezs" };

const query = `
select pg_database_size(current_database()) as database_bytes,
       current_setting('max_connections')::int as connection_limit,
       (select count(*) from pg_stat_activity where datname=current_database()) as connections,
       (select count(*) from public.barbershops) as barbershops,
       (select count(*) from public.barbers) as professionals,
       (select count(*) from public.customers) as customers,
       (select count(*) from public.appointments) as appointments,
       (select count(*) from public.payments) as payments,
       (select count(*) from public.subscriptions) as subscriptions,
       (select count(*) from public.audit_logs) as audit_records,
       (select count(*) from auth.users) as auth_accounts,
       (select count(*) from storage.objects) as storage_objects,
       (select count(*) from storage.objects where coalesce(metadata->>'size','') !~ '^[0-9]+$') as storage_sizes_unknown,
       (select coalesce(sum((metadata->>'size')::bigint) filter (where (metadata->>'size') ~ '^[0-9]+$'),0) from storage.objects) as storage_bytes,
       (select count(*) from storage.objects where bucket_id='barbershop-logos') as logos,
       (select count(*) from storage.objects where bucket_id='barber-photos') as private_photos,
       (select count(*) from supabase_migrations.schema_migrations) as migrations
`;

function level(value, limit) {
  const fraction = Number(value) / Number(limit);
  if (!Number.isFinite(fraction)) return "unavailable";
  if (fraction >= 0.85) return "critical";
  if (fraction >= 0.7) return "warning";
  return fraction >= 0.5 ? "watch" : "normal";
}

const rows = [];
for (const [label, ref] of Object.entries(projects)) {
  try {
    const text = execFileSync(process.execPath, [cli, "db", "query", "--remote=" + ref, "--read-only", "--output-format", "json", query],
      { encoding: "utf8", timeout: 30_000, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    const { rows: results } = JSON.parse(text);
    if (results.length !== 1) throw new Error("unexpected result");
    rows.push({ project: label, measured: results[0] });
  } catch {
    rows.push({ project: label, status: "unavailable" });
  }
}
const checkedAt = new Date().toISOString();
for (const row of rows) {
  if (!row.measured) continue;
  const m = row.measured;
  row.database = level(m.database_bytes, 500_000_000);
  row.connections = level(m.connections, m.connection_limit);
  row.storage = Number(m.storage_sizes_unknown) === 0 ? level(m.storage_bytes, 1_000_000_000) : "unavailable";
}
const complete = rows.every(row => row.measured && row.storage !== "unavailable");
const orgBytes = complete ? rows.reduce((total, row) => total + Number(row.measured.storage_bytes), 0) : null;
const orgStatus = complete ? level(orgBytes, 1_000_000_000) : "unavailable";
console.log(JSON.stringify({ checked_at: checkedAt, projects: rows, organization_storage_bytes: orgBytes, organization_storage: orgStatus }));
if (!complete) process.exitCode = 1;
else if (orgStatus === "critical" || rows.some(row => [row.database, row.connections, row.storage].includes("critical"))) process.exitCode = 2;
