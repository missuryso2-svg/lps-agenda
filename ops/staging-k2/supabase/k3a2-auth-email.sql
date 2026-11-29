-- Staging-only installation. Apply explicitly to kffhoimijhsddodqxezs; never via db push.
begin;

create table if not exists private.k3a2_auth_email (
  event_digest text primary key check (event_digest ~ '^[0-9a-f]{64}$'),
  challenge_digest text not null unique check (challenge_digest ~ '^[0-9a-f]{64}$'),
  reserved_at timestamptz not null,
  delivered boolean not null default false
);
alter table private.k3a2_auth_email enable row level security;
revoke all on private.k3a2_auth_email from public, anon, authenticated, service_role;

create or replace function public.k3a2_email_reserve(p_event text, p_challenge text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  observed_at timestamptz;
  existing private.k3a2_auth_email;
begin
  if p_event is null or p_event !~ '^[0-9a-f]{64}$'
    or p_challenge is null or p_challenge !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid reservation' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(1327796882, 211970986);
  observed_at := pg_catalog.clock_timestamp();
  delete from private.k3a2_auth_email where reserved_at <= observed_at - interval '24 hours';

  select * into existing from private.k3a2_auth_email where event_digest = p_event;
  if found then
    if existing.challenge_digest = p_challenge and existing.delivered then return 'delivered'; end if;
    return 'duplicate';
  end if;

  select * into existing from private.k3a2_auth_email where challenge_digest = p_challenge;
  if found then
    if existing.delivered then return 'delivered'; end if;
    return 'duplicate';
  end if;

  if (select count(*) from private.k3a2_auth_email
        where reserved_at > observed_at - interval '1 hour') >= 4 then
    return 'limit';
  end if;

  insert into private.k3a2_auth_email(event_digest, challenge_digest, reserved_at)
  values (p_event, p_challenge, observed_at);
  return 'reserved';
end;
$$;

create or replace function public.k3a2_email_complete(p_challenge text)
returns boolean
language sql security definer set search_path = ''
as $$
  with changed as (
    update private.k3a2_auth_email set delivered = true where challenge_digest = p_challenge
    returning 1
  )
  select exists (select 1 from changed);
$$;

revoke all on function public.k3a2_email_reserve(text, text), public.k3a2_email_complete(text)
  from public, anon, authenticated, service_role;
grant execute on function public.k3a2_email_reserve(text, text), public.k3a2_email_complete(text)
  to service_role;

commit;
