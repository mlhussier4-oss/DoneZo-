-- Owner request 2026-12-30: on the admin dashboard, show how many providers and homeowners used HomeHire
-- (signed in) today and over all time, next to how many there are, plus a per-day feed.
--
-- One row per person per day they used the site while signed in (Austin time). Written by the app at most
-- once a day per browser (see src/lib/supabase/proxy.ts); read only through admin_activity().

create table public.user_daily_activity (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  role public.app_role not null,
  primary key (user_id, day)
);
create index user_daily_activity_day_idx on public.user_daily_activity (day, role);
alter table public.user_daily_activity enable row level security;
-- No policies: nobody reads or writes the table directly.
revoke all on public.user_daily_activity from public, anon, authenticated;

-- Called by the signed-in user's own session: records today for them, once.
create function public.note_activity()
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.user_daily_activity (user_id, day, role)
  select p.id, (now() at time zone 'America/Chicago')::date, p.role
  from public.profiles p
  where p.id = auth.uid()
  on conflict do nothing;
$$;
revoke all on function public.note_activity() from public, anon;
grant execute on function public.note_activity() to authenticated;

-- Back-fill: each existing account's last sign-in day (the only history we have).
insert into public.user_daily_activity (user_id, day, role)
select u.id, (u.last_sign_in_at at time zone 'America/Chicago')::date, p.role
from auth.users u join public.profiles p on p.id = u.id
where u.last_sign_in_at is not null
on conflict do nothing;

-- Admin only: today, all time and the last p_days days. Leaves out admins and App Store review accounts;
-- homeowners are counted only with an email (a real login), matching the dashboard's customer count.
create function public.admin_activity(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Chicago')::date;
  v_days integer := least(greatest(coalesce(p_days, 30), 1), 365);
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return (
    with people as (
      select p.id, p.role from public.profiles p
      where not p.is_review_account
        and (p.role = 'provider' or (p.role = 'customer' and p.email is not null))
    ),
    act as (
      select a.user_id, a.day, pe.role from public.user_daily_activity a join people pe on pe.id = a.user_id
    )
    select jsonb_build_object(
      'today', v_today,
      'providers_total', (select count(*) from people where role = 'provider'),
      'customers_total', (select count(*) from people where role = 'customer'),
      'providers_today', (select count(*) from act where role = 'provider' and day = v_today),
      'customers_today', (select count(*) from act where role = 'customer' and day = v_today),
      'providers_ever', (select count(distinct user_id) from act where role = 'provider'),
      'customers_ever', (select count(distinct user_id) from act where role = 'customer'),
      'daily', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'day', d.day,
          'providers', (select count(*) from act where act.day = d.day and act.role = 'provider'),
          'customers', (select count(*) from act where act.day = d.day and act.role = 'customer')
        ) order by d.day desc), '[]'::jsonb)
        from (select generate_series(v_today - (v_days - 1), v_today, interval '1 day')::date as day) d
      )
    )
  );
end;
$$;
revoke all on function public.admin_activity(integer) from public, anon;
grant execute on function public.admin_activity(integer) to authenticated;
