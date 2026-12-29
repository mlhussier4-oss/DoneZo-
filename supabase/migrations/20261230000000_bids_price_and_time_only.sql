-- Owner decision 2026-12-29: a bid is only a price and when the pro can do the job (a date + a time of day),
-- chosen from fixed options. No free text at all, so pros can't slip in phone numbers or arrange to meet
-- outside HomeHire. Turf quote-visit offers likewise become tap-to-choose times, with no note.
-- Older bids keep whatever text they already have.

alter table public.bids alter column included drop not null;
alter table public.bids drop constraint if exists bids_included_check;
alter table public.bids add constraint bids_included_check check (included is null or char_length(included) between 1 and 2000);
-- Filled in by the trigger below; the default only lets an insert leave it out.
alter table public.bids alter column availability set default '';
alter table public.bids add column available_on date;
alter table public.bids add column available_window text check (available_window in ('morning', 'afternoon', 'evening', 'anytime'));

-- Pros can write only the price and the date/time choice; the text columns are no longer writable.
revoke insert, update on public.bids from authenticated;
grant insert (request_id, business_id, price_cents, available_on, available_window) on public.bids to authenticated;
grant update (price_cents, available_on, available_window, status) on public.bids to authenticated;

-- Builds the "when" text from the two choices, so it can never hold anything typed by a pro.
create function public.bids_price_and_time_only()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_today date := (now() at time zone 'America/Chicago')::date;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' or new.available_on is distinct from old.available_on or new.available_window is distinct from old.available_window then
    if new.available_on is null or new.available_window is null then
      raise exception 'Pick the day and time of day you can do the job' using errcode = 'P0001';
    end if;
    if new.available_on < v_today or new.available_on > v_today + 60 then
      raise exception 'Pick a day between today and 60 days from now' using errcode = 'P0001';
    end if;
    new.availability := to_char(new.available_on, 'FMDy, FMMon FMDD') || ' · ' || case new.available_window
      when 'morning' then 'Morning (8am–12pm)'
      when 'afternoon' then 'Afternoon (12–5pm)'
      when 'evening' then 'Evening (5–8pm)'
      else 'Any time that day' end;
  end if;
  if tg_op = 'INSERT' then
    new.included := null; new.exclusions := null; new.additional_charges := null; new.message := null;
  end if;
  return new;
end;
$$;
revoke all on function public.bids_price_and_time_only() from public, anon, authenticated;
create trigger bids_a_price_and_time_only before insert or update on public.bids
  for each row execute function public.bids_price_and_time_only();

-- Booking scope no longer assumes there is an "included" text. Edited in place on the live definition so the
-- earlier in-place wording changes (20261207000000) are kept.
do $do$
declare
  v_def text := pg_get_functiondef('public.accept_bid(uuid)'::regprocedure);
  v_old text := $o$  v_scope := 'Included: ' || v_bid.included
    || coalesce(E'\nNot included: ' || nullif(v_bid.exclusions, ''), '')
    || coalesce(E'\nPossible extra charges: ' || nullif(v_bid.additional_charges, ''), '')
    || E'\nAvailability: ' || v_bid.availability;$o$;
  v_new text := $n$  v_scope := coalesce('Included: ' || nullif(v_bid.included, '') || E'\n', '')
    || coalesce('Not included: ' || nullif(v_bid.exclusions, '') || E'\n', '')
    || 'Availability: ' || v_bid.availability;$n$;
begin
  if position(v_old in v_def) = 0 then raise exception 'accept_bid scope text not found'; end if;
  execute replace(v_def, v_old, v_new);
end
$do$;

-- Quote visits: only fixed time choices (comma-separated), and no note.
create or replace function public.offer_quote_visit(p_request_id uuid, p_business_id uuid, p_availability text, p_note text)
returns public.quote_visits language plpgsql security definer set search_path = '' as $$
declare
  v_req public.service_requests;
  v_visit public.quote_visits;
  v_name text;
  v_times text[] := string_to_array(coalesce(p_availability, ''), ', ');
begin
  if not exists (select 1 from public.business_members m where m.business_id = p_business_id and m.user_id = auth.uid() and m.role in ('owner', 'manager')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into v_req from public.service_requests where id = p_request_id for update;
  if v_req.id is null or not v_req.in_person_quote then raise exception 'This job takes regular bids' using errcode = 'P0001'; end if;
  if v_req.status <> 'open' or v_req.expires_at <= now() or not public.business_can_see_request(v_req.id, p_business_id) then
    raise exception 'This job is no longer open' using errcode = 'P0001';
  end if;
  if coalesce(array_length(v_times, 1), 0) = 0
     or not v_times <@ array['Weekday mornings', 'Weekday afternoons', 'Weekday evenings', 'Saturdays', 'Sundays'] then
    raise exception 'Pick when you can come out' using errcode = 'P0001';
  end if;

  insert into public.quote_visits (request_id, business_id, availability, note)
  values (v_req.id, p_business_id, p_availability, null)
  on conflict (request_id, business_id) do update
    set availability = excluded.availability, note = null,
        status = case when public.quote_visits.status = 'withdrawn' then 'offered' else public.quote_visits.status end
  returning * into v_visit;

  if v_visit.status = 'offered' and v_visit.created_at = v_visit.updated_at then
    select name into v_name from public.businesses where id = p_business_id;
    perform public.notify(v_req.customer_id, 'quote_visit', v_name || ' can come out for a quote',
      'Open your job to see their times and invite them.', '/customer/requests/' || v_req.id);
  end if;
  return v_visit;
end;
$$;
