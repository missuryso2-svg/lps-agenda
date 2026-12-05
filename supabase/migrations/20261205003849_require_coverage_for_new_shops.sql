begin;

-- Mark new shops at insertion, including privileged provisioning outside the
-- onboarding RPC. Existing shops deliberately receive no marker.
create table private.shops_requiring_booking_coverage (
  shop_id uuid primary key references public.barbershops(id) on delete cascade
);
alter table private.shops_requiring_booking_coverage enable row level security;
revoke all on private.shops_requiring_booking_coverage from public, anon, authenticated, service_role;

create function private.mark_shop_booking_coverage_required() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.shops_requiring_booking_coverage (shop_id) values (new.id);
  return new;
end;
$$;
revoke all on function private.mark_shop_booking_coverage_required() from public, anon, authenticated, service_role;
create trigger barbershops_require_booking_coverage
  after insert on public.barbershops
  for each row execute function private.mark_shop_booking_coverage_required();

-- Reuse the verified trial and Pix coverage checks. Keep the existing grace
-- and legacy gateway behavior only for shops present before this migration.
create or replace function private.booking_access_before_holds(shop uuid, at_time timestamptz) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  sub public.subscriptions%rowtype;
  manual boolean;
  coverage_required boolean;
  allowed boolean;
  reason text;
  grace boolean := false;
  competence_month date;
begin
  select exists(select from private.shops_requiring_booking_coverage where shop_id=shop)
    into coverage_required;
  select coverage_required
    or exists(select from private.automatic_trial_followup_shops where shop_id=shop)
    or exists(select from private.manual_trial_intents where barbershop_id=shop)
    or exists(select from public.subscriptions where barbershop_id=shop and gateway='manual_pix') into manual;
  -- The existing partial unique index admits at most one current subscription.
  select * into sub from public.subscriptions where barbershop_id=shop
    and status in ('pending','trialing','active','past_due');
  if not manual then
    allowed := not private.is_subscription_booking_blocked(sub.status,sub.grace_period_ends_at,at_time);
    grace := sub.status='past_due' and allowed;
  elsif sub.gateway is distinct from 'manual_pix' then
    allowed := false;
    reason := case when sub.id is null then 'no_coverage' else 'mixed_origin' end;
  elsif sub.status='trialing' then
    allowed := at_time >= sub.trial_started_at and at_time < sub.trial_ends_at;
    reason := case when allowed then 'trial' else 'trial_ended' end;
  elsif not coverage_required and sub.agreement_at is not null and sub.status='past_due' then
    allowed := exists(select from public.payments p where p.subscription_id=sub.id
      and p.barbershop_id=shop and p.gateway='manual_pix' and p.status='overdue' and p.due_at<=at_time)
      and at_time >= sub.past_due_since
      and not private.is_subscription_booking_blocked(sub.status,sub.grace_period_ends_at,at_time);
    grace := allowed;
    reason := 'past_due';
  elsif sub.agreement_at is not null and sub.status='active' and at_time >= sub.current_period_start
    and at_time < sub.current_period_end then
    -- Map the covered month to the explicitly agreed first competence.
    competence_month := (sub.first_competence + age(date_trunc('month',sub.current_period_start at time zone sub.contract_timezone),
      date_trunc('month',sub.coverage_starts_at at time zone sub.contract_timezone)))::date;
    allowed := exists(select from public.payments p where p.subscription_id=sub.id and p.barbershop_id=shop
      and p.gateway='manual_pix' and p.competence=competence_month and p.status='paid' and p.verified_at<=at_time);
    reason := case when allowed then 'paid' else 'no_coverage' end;
  else
    allowed := false;
    reason := 'no_coverage';
  end if;
  return jsonb_build_object('allowed',coalesce(allowed,false),'state',case when grace then 'grace'
    when allowed then 'normal' else 'blocked' end,'subscription_status',sub.status,
    'past_due_since',sub.past_due_since,'grace_period_ends_at',sub.grace_period_ends_at,
    'seconds_remaining',case when grace then greatest(0,ceil(extract(epoch from sub.grace_period_ends_at-at_time))) end,
    'manual',manual,'reason',reason);
end $$;

commit;
