-- Owner request 2026-12-30: a notification to every admin each time a pro subscribes (free month or paid,
-- including someone coming back after cancelling), shown in the admin dashboard's Notifications and pushed to
-- the admin's phone (same push system as pros and homeowners). Duplicate Stripe webhooks and a free month
-- turning into a paid one don't alert again.
create function public.notify_admins_new_subscriber()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  b record;
  v_owner text;
begin
  if new.status not in ('trialing', 'active') then return null; end if;
  if tg_op = 'UPDATE' and old.status in ('trialing', 'active', 'past_due')
     and old.stripe_subscription_id is not distinct from new.stripe_subscription_id then return null; end if;
  select bz.name, bz.created_by, bz.is_review_account, bz.marketplace_enabled, p.name as plan
    into b from public.businesses bz left join public.plans p on p.id = bz.plan_id where bz.id = new.business_id;
  if b.name is null or b.is_review_account then return null; end if;
  select pr.full_name into v_owner from public.profiles pr where pr.id = b.created_by;
  insert into public.notifications (user_id, kind, title, body, link)
  select a.id, 'admin_new_subscriber',
         left('New subscriber: ' || b.name, 120),
         left(concat_ws(' · ', nullif(v_owner, ''), b.plan,
           case when new.status = 'trialing' then 'Free month started' else 'Paid' end,
           case when b.marketplace_enabled then 'Marketplace on' else 'Business tools only' end), 300),
         '/admin/businesses'
  from public.profiles a
  where a.role = 'admin';
  return null;
exception when others then
  return null; -- an alert must never block saving a subscription
end;
$$;
revoke all on function public.notify_admins_new_subscriber() from public, anon, authenticated;

create trigger business_subscriptions_notify_admins after insert or update of status, stripe_subscription_id on public.business_subscriptions
  for each row execute function public.notify_admins_new_subscriber();
