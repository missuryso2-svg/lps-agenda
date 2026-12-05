\set ON_ERROR_STOP on
-- Run in disposable QA after migration 38. All fixtures roll back.
\ir b2b-fixtures.sql
begin;
update private.manual_trial_activation set enabled=false;
update private.automatic_premium_trial_activation set enabled=false;

-- Represent an existing shop with the same absence of a marker as before rollout.
alter table public.barbershops disable trigger barbershops_require_booking_coverage;
insert into public.barbershops(name,slug) values('QA legacy','qa-legacy-'||gen_random_uuid()) returning id as legacy \gset
set constraints all immediate;
alter table public.barbershops enable trigger barbershops_require_booking_coverage;
set constraints all deferred;
select pg_temp.verify('legacy shop without a contract keeps its existing access',
  (public.get_barbershop_booking_access(:'legacy')->>'allowed')::boolean);

select gen_random_uuid() as owner, gen_random_uuid() as trial_owner,
  gen_random_uuid() as operator, gen_random_uuid() as factor, gen_random_uuid() as session \gset
insert into auth.users(id,email_confirmed_at) values(:'owner',now()),(:'trial_owner',now()),(:'operator',now());
insert into private.financial_operators(user_id,level,infrastructure_identity,grant_reason)
values(:'operator','operator',session_user,'Synthetic booking coverage QA');
insert into auth.mfa_factors(id,user_id,created_at,updated_at,factor_type,status)
values(:'factor',:'operator',now(),now(),'totp','verified');
insert into auth.sessions(id,user_id,aal,factor_id) values(:'session',:'operator','aal2',:'factor');
select jsonb_build_object('sub',:'operator','role','authenticated','aal','aal2','session_id',:'session') as operator_jwt \gset

set local session authorization authenticator;
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',:'owner','role','authenticated')::text,true) as claims \gset
select public.create_barbershop('QA new','qa-new-'||gen_random_uuid()) as shop \gset
select pg_temp.rejected('authenticated cannot provision via direct insert',
  'insert into public.barbershops(name,slug) values (''Bypass QA'',''qa-no-direct'')','42501');
select pg_temp.rejected('owner cannot clear the coverage requirement',
  format('delete from private.shops_requiring_booking_coverage where shop_id=%L',:'shop'),'42501');
set local role service_role;
select pg_temp.verify('new onboarding returns no_coverage through booking Data API',
  public.get_barbershop_booking_access(:'shop')->>'reason'='no_coverage'
  and not (public.get_barbershop_booking_access(:'shop')->>'allowed')::boolean);
insert into public.barbershops(name,slug) values('QA provisioned','qa-provision-'||gen_random_uuid()) returning id as direct \gset
select pg_temp.verify('privileged direct provisioning is also blocked',
  not (public.get_barbershop_booking_access(:'direct')->>'allowed')::boolean);
select pg_temp.rejected('service role cannot remove coverage requirement',
  format('delete from private.shops_requiring_booking_coverage where shop_id=%L',:'direct'),'42501');
reset session authorization;
delete from public.barbershops where id=:'direct';
select pg_temp.verify('shop deletion cascades to private policy marker',
  not exists(select from private.shops_requiring_booking_coverage where shop_id=:'direct'));

-- Exercise the same insertion path the public booking service uses.
select (current_date+10+time '09:00') at time zone 'UTC' as slot,
  extract(dow from current_date+10)::integer as weekday \gset
update public.barbershops set timezone='UTC' where id=:'shop';
insert into public.barbers(barbershop_id,name) values(:'shop','QA barber') returning id as barber \gset
insert into public.services(barbershop_id,name,duration_minutes,price_cents)
values(:'shop','QA service',30,4321) returning id as service \gset
insert into public.customers(barbershop_id,full_name) values(:'shop','QA customer') returning id as customer \gset
insert into public.barber_services(barbershop_id,barber_id,service_id) values(:'shop',:'barber',:'service');
insert into public.business_hours(barbershop_id,weekday,opens_at,closes_at) values(:'shop',:weekday,'09:00','18:00');
insert into public.barber_working_hours(barbershop_id,barber_id,weekday,starts_at,ends_at)
values(:'shop',:'barber',:weekday,'09:00','18:00');
select format('insert into public.appointments(barbershop_id,barber_id,service_id,customer_id,starts_at,ends_at,price_cents) values(%L,%L,%L,%L,%L,%L,4321)',
  :'shop',:'barber',:'service',:'customer',:'slot',:'slot'::timestamptz+interval '30 minutes') as booking \gset
set local session authorization authenticator;
set local role service_role;
select pg_temp.rejected('public booking insert is blocked without coverage',:'booking','P0001');
reset session authorization;

update private.automatic_premium_trial_activation set enabled=true;
select set_config('request.jwt.claims',jsonb_build_object('sub',:'trial_owner','role','authenticated')::text,true) as claims \gset
select public.create_barbershop('QA trial','qa-trial-'||gen_random_uuid()) as trial_shop \gset
select started_at as started,ends_at as expires from private.automatic_premium_trials where shop_id=:'trial_shop' \gset
select pg_temp.verify('eligible automatic trial allows booking until exact expiry',
  (private.booking_access_at(:'trial_shop',:'started')->>'allowed')::boolean
  and (private.booking_access_at(:'trial_shop',:'expires'::timestamptz-interval '1 microsecond')->>'allowed')::boolean
  and not (private.booking_access_at(:'trial_shop',:'expires')->>'allowed')::boolean);
select pg_temp.verify('expiration preserves tenant and its trial',
  exists(select from public.barbershops where id=:'trial_shop')
  and exists(select from private.automatic_premium_trials where shop_id=:'trial_shop'));

select to_jsonb(pg_temp.terms()) || jsonb_build_object(
  'coverage_start',clock_timestamp(),'first_month',date_trunc('month',clock_timestamp() at time zone 'UTC')::date,
  'first_due',clock_timestamp()+interval '7 days','renewal_day',15,'due_day',15,'due_month_offset',1,'zone','UTC'
) as terms \gset
set local session authorization authenticator;
set local role authenticated;
select set_config('request.jwt.claims', :'operator_jwt', true) as claims \gset
select public.finance_agreement(gen_random_uuid(),:'shop',:'terms','QA agreement','QA approved')->>'contract' as contract \gset
select public.finance_invoice(gen_random_uuid(),:'shop',:'contract',(:'terms'::jsonb->>'first_month')::date)->>'invoice' as invoice \gset
reset session authorization;
select pg_temp.verify('pending manual agreement and invoice do not grant coverage',
  not (public.get_barbershop_booking_access(:'shop')->>'allowed')::boolean);
set local session authorization authenticator;
set local role authenticated;
select set_config('request.jwt.claims', :'operator_jwt', true) as claims \gset
select public.finance_confirm_pix(gen_random_uuid(),:'shop',:'contract',:'invoice',4321,clock_timestamp(),true,'qa-coverage');
reset session authorization;
select pg_temp.verify('verified Pix unlocks the paid period without granting coverage outside it',
  public.get_barbershop_booking_access(:'shop')->>'reason'='paid'
  and (public.get_barbershop_booking_access(:'shop')->>'allowed')::boolean
  and not (private.booking_access_at(:'shop',clock_timestamp()+interval '2 months')->>'allowed')::boolean);
set local session authorization authenticator;
set local role service_role;
:booking;
reset session authorization;
select pg_temp.verify('same booking insert succeeds under verified coverage',
  (select count(*)=1 from public.appointments where barbershop_id=:'shop' and starts_at=:'slot'));
rollback;
