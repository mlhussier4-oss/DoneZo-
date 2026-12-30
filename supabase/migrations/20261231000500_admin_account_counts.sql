-- Owner request 2026-12-30: two big live counters on the admin dashboard, every pro account and every homeowner
-- account created with an email. Pros = provider logins (business owners and their team members); homeowners =
-- customer logins with an email (guest posters without an email are not counted). Apple review accounts excluded.
create or replace function public.admin_account_counts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz constant text := 'America/Chicago';
  v_today date := (now() at time zone v_tz)::date;
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return (
    with p as (
      select role, created_at from public.profiles
      where email is not null and not is_review_account and role in ('provider', 'customer')
    )
    select jsonb_build_object(
      'pros', count(*) filter (where role = 'provider'),
      'pros_today', count(*) filter (where role = 'provider' and (created_at at time zone v_tz)::date = v_today),
      'pros_30d', count(*) filter (where role = 'provider' and (created_at at time zone v_tz)::date > v_today - 30),
      'homeowners', count(*) filter (where role = 'customer'),
      'homeowners_today', count(*) filter (where role = 'customer' and (created_at at time zone v_tz)::date = v_today),
      'homeowners_30d', count(*) filter (where role = 'customer' and (created_at at time zone v_tz)::date > v_today - 30),
      'checked_at', now())
    from p);
end;
$$;

revoke all on function public.admin_account_counts() from public, anon;
grant execute on function public.admin_account_counts() to authenticated;
