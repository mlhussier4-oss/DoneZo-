-- Owner request 2026-12-30: when a marketplace job's invoice becomes fully paid (Stripe-verified card payment,
-- or the pro marking cash/Venmo/Cash App/check as received), the homeowner automatically gets a "Paid, thank you"
-- message in the job chat with a link to the paid invoice (their receipt), plus one notification / phone alert.

-- The receipt sends its own notification, so the generic "New message from your provider" one is skipped for it.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.notify_new_message'::regproc);
  d := replace(d, E'begin\n  select * into b from public.bookings where id = new.booking_id;',
    E'begin\n  if coalesce(current_setting(''homehire.receipt'', true), '''') = ''on'' then return null; end if;\n  select * into b from public.bookings where id = new.booking_id;');
  if position('homehire.receipt' in d) = 0 then raise exception 'notify_new_message changed; update this migration'; end if;
  execute d;
end $$;

create function public.send_paid_receipt()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings;
  v_sender uuid;
  v_site text;
  v_link text;
  v_how text;
begin
  if new.status <> 'paid' or old.status = 'paid' or new.job_id is null then return null; end if;
  select * into b from public.bookings where job_id = new.job_id and status in ('active', 'completed') order by created_at desc limit 1;
  if b.id is null then return null; end if;
  select bz.created_by into v_sender from public.businesses bz where bz.id = new.business_id;
  if v_sender is null then return null; end if;

  select regexp_replace(decrypted_secret, '/api/push$', '') into v_site from vault.decrypted_secrets where name = 'push_webhook_url';
  v_link := coalesce(v_site, '') || '/i/' || new.public_token;
  v_how := case when exists (select 1 from public.payment_records r where r.invoice_id = new.id and r.verification = 'stripe_verified')
                then 'by card' else 'and recorded by your pro' end;

  perform set_config('homehire.receipt', 'on', true);
  insert into public.messages (booking_id, sender_id, body)
  values (coalesce(b.parent_booking_id, b.id), v_sender,
          'Payment received ' || v_how || ': $' || to_char(new.total_cents / 100.0, 'FM999,999,990.00')
          || ' for Invoice #' || new.number || '. Thank you! Your paid receipt: ' || v_link);
  perform set_config('homehire.receipt', 'off', true);

  perform public.notify(b.customer_id, 'payment_receipt', 'Paid, thank you!',
    left('Your $' || to_char(new.total_cents / 100.0, 'FM999,999,990.00') || ' payment for Invoice #' || new.number || ' was received. Tap to see your receipt.', 300),
    '/i/' || new.public_token);
  return null;
exception when others then
  perform set_config('homehire.receipt', 'off', true);
  return null; -- a receipt must never block recording a payment
end;
$$;
revoke all on function public.send_paid_receipt() from public, anon, authenticated;

create trigger invoices_z_paid_receipt after update on public.invoices
  for each row when (new.status = 'paid' and old.status is distinct from 'paid')
  execute function public.send_paid_receipt();
