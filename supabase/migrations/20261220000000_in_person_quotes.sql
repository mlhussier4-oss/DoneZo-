-- Owner request 2026-12-29: in-person quotes for big jobs (Artificial turf for now).
-- A homeowner can ask pros to come look before pricing. Pros can't send a price straight away; they offer a
-- quote visit with their available times. The homeowner invites as many pros as they like, and a private chat
-- opens only with the pros they invite (the homeowner stays in control of who can message them). After the visit,
-- an invited pro sends their price as a normal sealed bid. When the homeowner approves one, the job is booked and
-- closes for everyone, exactly like any other job.

-- Which services offer the option.
alter table public.service_categories add column allows_in_person_quote boolean not null default false;
update public.service_categories set allows_in_person_quote = true where slug = 'turf-installation';

alter table public.service_requests add column in_person_quote boolean not null default false;
grant insert (in_person_quote) on public.service_requests to authenticated;

-- Only on services that offer it; and visits take time, so these jobs stay open 14 days instead of 7.
create function public.service_requests_in_person()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.in_person_quote then
    if not exists (select 1 from public.service_categories where id = new.category_id and allows_in_person_quote) then
      raise exception 'In-person quotes aren''t available for this service' using errcode = 'P0001';
    end if;
    new.expires_at := now() + interval '14 days';
  end if;
  return new;
end;
$$;
revoke all on function public.service_requests_in_person() from public, anon, authenticated;
create trigger service_requests_in_person before insert on public.service_requests
  for each row execute function public.service_requests_in_person();

-- The choice is made when posting and can't be changed afterwards by the customer.
create function public.service_requests_in_person_locked()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if current_user not in ('postgres', 'service_role', 'supabase_admin') and new.in_person_quote is distinct from old.in_person_quote then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.service_requests_in_person_locked() from public, anon, authenticated;
create trigger service_requests_in_person_locked before update on public.service_requests
  for each row execute function public.service_requests_in_person_locked();

-- ---------------------------------------------------------------------
-- Quote visits: a pro's offer to come out, and the homeowner's invitation
-- ---------------------------------------------------------------------
create table public.quote_visits (
  id           uuid primary key default gen_random_uuid(),
  request_id   uuid not null references public.service_requests (id) on delete cascade,
  business_id  uuid not null references public.businesses (id) on delete cascade,
  availability text not null check (char_length(availability) between 1 and 300),
  note         text check (char_length(note) <= 1000),
  status       text not null default 'offered' check (status in ('offered', 'invited', 'withdrawn')),
  invited_at   timestamptz,
  created_by   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (request_id, business_id)
);
create index quote_visits_business_idx on public.quote_visits (business_id, created_at desc);
create trigger quote_visits_set_updated_at before update on public.quote_visits
  for each row execute function public.set_updated_at();
alter table public.quote_visits enable row level security;

-- Read-only to the pro who offered, the homeowner who posted, and admins. All writes go through the functions below.
create policy "quote_visits: own business reads" on public.quote_visits for select to authenticated
  using ((select public.is_business_member(business_id)));
create policy "quote_visits: request owner reads" on public.quote_visits for select to authenticated
  using (exists (select 1 from public.service_requests r where r.id = request_id and r.customer_id = (select auth.uid())));
create policy "quote_visits: admins read" on public.quote_visits for select to authenticated using ((select public.is_admin()));
grant select on public.quote_visits to authenticated;

-- Pros keep seeing a job they've offered to visit (like a job they've bid on), so the chat stays reachable.
create or replace function public.business_can_see_request(p_request_id uuid, p_business_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.service_requests r
    join public.businesses b on b.id = p_business_id
    where r.id = p_request_id
      and b.marketplace_enabled and not b.is_suspended and b.home_zip is not null
      and public.business_has_access(b.id)
      and b.is_review_account = public.is_review_request(r.id)
      and (
        exists (select 1 from public.bids x where x.request_id = r.id and x.business_id = b.id)
        or exists (select 1 from public.quote_visits q where q.request_id = r.id and q.business_id = b.id and q.status <> 'withdrawn')
        or (
          r.status = 'open' and r.expires_at > now()
          and exists (select 1 from public.provider_categories pc where pc.business_id = b.id and pc.category_id = r.category_id)
          and public.miles_between_zips(b.home_zip, r.zip) <= b.service_radius_miles
          and (r.head_start_until is null or r.head_start_until <= now() or r.invited_business_id = b.id or public.business_is_priority(b.id))
        )
      )
  );
$$;

-- A pro offers (or updates) a quote visit with the times they can come out.
create function public.offer_quote_visit(p_request_id uuid, p_business_id uuid, p_availability text, p_note text)
returns public.quote_visits language plpgsql security definer set search_path = '' as $$
declare
  v_req public.service_requests;
  v_visit public.quote_visits;
  v_name text;
begin
  if not exists (select 1 from public.business_members m where m.business_id = p_business_id and m.user_id = auth.uid() and m.role in ('owner', 'manager')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into v_req from public.service_requests where id = p_request_id for update;
  if v_req.id is null or not v_req.in_person_quote then raise exception 'This job takes regular bids' using errcode = 'P0001'; end if;
  if v_req.status <> 'open' or v_req.expires_at <= now() or not public.business_can_see_request(v_req.id, p_business_id) then
    raise exception 'This job is no longer open' using errcode = 'P0001';
  end if;
  if char_length(trim(coalesce(p_availability, ''))) = 0 then raise exception 'Say when you can come out' using errcode = 'P0001'; end if;

  insert into public.quote_visits (request_id, business_id, availability, note)
  values (v_req.id, p_business_id, left(trim(p_availability), 300), nullif(left(trim(coalesce(p_note, '')), 1000), ''))
  on conflict (request_id, business_id) do update
    set availability = excluded.availability, note = excluded.note,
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
revoke all on function public.offer_quote_visit(uuid, uuid, text, text) from public, anon;
grant execute on function public.offer_quote_visit(uuid, uuid, text, text) to authenticated;

-- A pro takes back an offer they haven't been invited on yet.
create function public.withdraw_quote_visit(p_visit_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.quote_visits;
begin
  select * into v from public.quote_visits where id = p_visit_id for update;
  if v.id is null or not exists (select 1 from public.business_members m where m.business_id = v.business_id and m.user_id = auth.uid() and m.role in ('owner', 'manager')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if v.status <> 'offered' then raise exception 'The homeowner already invited you. Message them instead.' using errcode = 'P0001'; end if;
  update public.quote_visits set status = 'withdrawn' where id = v.id;
end;
$$;
revoke all on function public.withdraw_quote_visit(uuid) from public, anon;
grant execute on function public.withdraw_quote_visit(uuid) to authenticated;

-- The homeowner invites a pro out. This opens their private chat.
create function public.invite_quote_visit(p_visit_id uuid)
returns public.quote_visits language plpgsql security definer set search_path = '' as $$
declare
  v public.quote_visits;
  v_req public.service_requests;
  v_category text;
begin
  select * into v from public.quote_visits where id = p_visit_id for update;
  if v.id is null then raise exception 'Not found' using errcode = 'P0001'; end if;
  select * into v_req from public.service_requests where id = v.request_id;
  if v_req.customer_id is distinct from auth.uid() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v_req.status not in ('open', 'pending') or v_req.expires_at <= now() then raise exception 'This job is closed' using errcode = 'P0001'; end if;
  if v.status = 'withdrawn' then raise exception 'This pro took back their offer' using errcode = 'P0001'; end if;
  if v.status = 'invited' then return v; end if;
  update public.quote_visits set status = 'invited', invited_at = now() where id = v.id returning * into v;
  select name into v_category from public.service_categories where id = v_req.category_id;
  perform public.notify_business(v.business_id, 'quote_visit_invited',
    (public.customer_card(v_req.customer_id) ->> 'first_name') || ' invited you out for a quote',
    'Message them to set a time for the ' || lower(v_category) || ' job. Send your price after the visit.',
    '/provider/marketplace/requests/' || v_req.id);
  return v;
end;
$$;
revoke all on function public.invite_quote_visit(uuid) from public, anon;
grant execute on function public.invite_quote_visit(uuid) to authenticated;

-- What the homeowner sees: each pro's offer, with the same profile details as a bid's Quick look.
create function public.request_quote_visits(p_request_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id, 'status', q.status, 'availability', q.availability, 'note', q.note,
    'created_at', q.created_at, 'invited_at', q.invited_at,
    'has_bid', exists (select 1 from public.bids x where x.request_id = q.request_id and x.business_id = q.business_id and x.status in ('submitted', 'accepted')),
    'business', jsonb_build_object(
      'id', b.id, 'name', b.name, 'logo_path', b.logo_path, 'years_experience', b.years_experience,
      'verified', b.verified_at is not null, 'insured', b.insured, 'accepted_payment_methods', b.accepted_payment_methods,
      'portfolio', coalesce((select jsonb_agg(p.storage_path) from (select storage_path from public.portfolio_photos
                             where business_id = b.id order by created_at desc limit 9) p), '[]'::jsonb),
      'description', left(b.description, 600), 'website', b.website,
      'recent_reviews', coalesce((select jsonb_agg(jsonb_build_object('rating', rv.rating, 'comment', left(rv.comment, 400), 'photos', rv.photo_paths,
                                   'created_at', rv.created_at, 'author', split_part(coalesce(pr.full_name, 'Customer'), ' ', 1)) order by rv.created_at desc)
                                  from (select * from public.reviews where business_id = b.id order by created_at desc limit 3) rv
                                  left join public.profiles pr on pr.id = rv.customer_id), '[]'::jsonb),
      'stats', public.business_public_stats(b.id))
  ) order by q.status = 'invited' desc, q.created_at), '[]'::jsonb)
  from public.quote_visits q
  join public.businesses b on b.id = q.business_id
  join public.service_requests r on r.id = q.request_id
  where q.request_id = p_request_id and r.customer_id = (select auth.uid()) and q.status in ('offered', 'invited');
$$;
revoke all on function public.request_quote_visits(uuid) from public, anon;
grant execute on function public.request_quote_visits(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Quote chat: only between the homeowner and a pro they invited, only while the job is still open
-- ---------------------------------------------------------------------
create table public.quote_messages (
  id         uuid primary key default gen_random_uuid(),
  visit_id   uuid not null references public.quote_visits (id) on delete cascade,
  sender_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body       text not null check (char_length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index quote_messages_visit_idx on public.quote_messages (visit_id, created_at);
alter table public.quote_messages enable row level security;

create function public.quote_visit_party(p_visit_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when r.customer_id = auth.uid() then 'customer'
    when public.is_business_member(q.business_id) then 'business'
  end
  from public.quote_visits q join public.service_requests r on r.id = q.request_id
  where q.id = p_visit_id;
$$;
revoke all on function public.quote_visit_party(uuid) from public, anon;
grant execute on function public.quote_visit_party(uuid) to authenticated;

create function public.quote_chat_open(p_visit_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.quote_visits q join public.service_requests r on r.id = q.request_id
    where q.id = p_visit_id and q.status = 'invited' and r.status in ('open', 'pending') and r.expires_at > now()
  );
$$;
revoke all on function public.quote_chat_open(uuid) from public, anon;
grant execute on function public.quote_chat_open(uuid) to authenticated;

create policy "quote_messages: parties read" on public.quote_messages for select to authenticated
  using ((select public.quote_visit_party(visit_id)) is not null);
create policy "quote_messages: admins read" on public.quote_messages for select to authenticated using ((select public.is_admin()));
create policy "quote_messages: parties write while open" on public.quote_messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and public.quote_visit_party(visit_id) is not null and public.quote_chat_open(visit_id));
grant select on public.quote_messages to authenticated;
grant insert (visit_id, body) on public.quote_messages to authenticated;
alter publication supabase_realtime add table public.quote_messages;

create function public.notify_new_quote_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  q public.quote_visits;
  r public.service_requests;
begin
  select * into q from public.quote_visits where id = new.visit_id;
  select * into r from public.service_requests where id = q.request_id;
  if new.sender_id = r.customer_id then
    insert into public.notifications (user_id, kind, title, body, link)
    select m.user_id, 'message', 'New message about your quote visit', left(new.body, 140), '/provider/marketplace/requests/' || r.id
    from public.business_members m where m.business_id = q.business_id and m.role in ('owner', 'manager') and m.user_id <> new.sender_id;
  else
    perform public.notify(r.customer_id, 'message', 'New message from ' || (select name from public.businesses where id = q.business_id),
      left(new.body, 140), '/customer/requests/' || r.id);
  end if;
  return null;
end;
$$;
revoke all on function public.notify_new_quote_message() from public, anon, authenticated;
create trigger quote_messages_notify after insert on public.quote_messages
  for each row execute function public.notify_new_quote_message();

-- ---------------------------------------------------------------------
-- Bids on in-person quote jobs: only from pros the homeowner invited out
-- ---------------------------------------------------------------------
create function public.request_is_in_person(p_request_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select in_person_quote from public.service_requests where id = p_request_id), false);
$$;
revoke all on function public.request_is_in_person(uuid) from public, anon;
grant execute on function public.request_is_in_person(uuid) to authenticated;

create or replace function public.bids_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_status public.request_status;
  v_expires timestamptz;
  v_in_person boolean;
begin
  if current_user in ('service_role', 'postgres', 'supabase_admin') then return new; end if;
  select status, expires_at into v_status, v_expires from public.service_requests where id = new.request_id;
  -- Read through a definer helper: a pro's own permissions may not show this column, and a missed read must not let a bid in.
  v_in_person := public.request_is_in_person(new.request_id);
  if tg_op = 'INSERT' then
    if v_status <> 'open' or v_expires <= now() or not public.business_can_see_request(new.request_id, new.business_id) then
      raise exception 'This job is no longer open for bids' using errcode = 'P0001';
    end if;
    if v_in_person and not public.quote_visit_invited(new.request_id, new.business_id) then
      raise exception 'This homeowner asked for an in-person quote. Offer a quote visit first; you can send your price once they invite you out.' using errcode = 'P0001';
    end if;
    new.status := 'submitted';
  else
    if new.request_id <> old.request_id or new.business_id <> old.business_id then
      raise exception 'Not allowed' using errcode = '42501';
    end if;
    if old.status <> 'submitted' or v_status <> 'open' then
      raise exception 'This bid can no longer be changed' using errcode = 'P0001';
    end if;
    if new.status not in ('submitted', 'withdrawn') then
      raise exception 'Not allowed' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create function public.quote_visit_invited(p_request_id uuid, p_business_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.quote_visits where request_id = p_request_id and business_id = p_business_id and status = 'invited');
$$;
revoke all on function public.quote_visit_invited(uuid, uuid) from public, anon;
grant execute on function public.quote_visit_invited(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Alerts and the job board say it's an in-person quote
-- ---------------------------------------------------------------------
create or replace function public.notify_new_request()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_category text;
  v_review boolean := coalesce((select p.is_review_account from public.profiles p where p.id = new.customer_id), false);
  v_ask text := case when new.in_person_quote then 'In-person quote requested. Offer a quote visit.' else 'Take a look and send a bid.' end;
  b uuid;
begin
  select name into v_category from public.service_categories where id = new.category_id;
  for b in select * from public.request_eligible_businesses(new.category_id, new.zip, v_review) loop
    if new.head_start_until is null then
      perform public.notify_business(b, 'new_request', 'New ' || lower(v_category) || ' job near you',
        'ZIP ' || new.zip || '. ' || v_ask, '/provider/marketplace/requests/' || new.id);
    elsif public.business_is_priority(b) then
      perform public.notify_business(b, 'new_request', 'New ' || lower(v_category) || ' job near you',
        case when new.in_person_quote then 'You have a 5-minute head start on your quote visit offer! ZIP ' || new.zip || '.'
             else 'You have a 5-minute head start on your bid! ZIP ' || new.zip || '.' end,
        '/provider/marketplace/requests/' || new.id);
    end if;
  end loop;
  return null;
end;
$$;

create or replace function public.notify_after_head_start()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r record;
  b uuid;
  v_review boolean;
  v_count integer := 0;
begin
  for r in
    select sr.id, sr.category_id, sr.zip, sr.customer_id, sr.invited_business_id, sr.in_person_quote, c.name as category
    from public.service_requests sr join public.service_categories c on c.id = sr.category_id
    where sr.head_start_until is not null and sr.head_start_until <= now() and sr.others_notified_at is null
    for update of sr skip locked
  loop
    update public.service_requests set others_notified_at = now() where id = r.id;
    if (select status from public.service_requests where id = r.id) = 'open' then
      v_review := coalesce((select p.is_review_account from public.profiles p where p.id = r.customer_id), false);
      for b in select * from public.request_eligible_businesses(r.category_id, r.zip, v_review) loop
        if not public.business_is_priority(b) and b is distinct from r.invited_business_id then
          perform public.notify_business(b, 'new_request', 'New ' || lower(r.category) || ' job near you',
            'ZIP ' || r.zip || '. ' || case when r.in_person_quote then 'In-person quote requested. Offer a quote visit.' else 'Take a look and send a bid.' end,
            '/provider/marketplace/requests/' || r.id);
        end if;
      end loop;
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

drop function public.marketplace_feed();
create function public.marketplace_feed()
returns table (id uuid, category_name text, category_icon text, description text, details jsonb, timing public.request_timing,
  preferred_date date, zip text, miles numeric, created_at timestamptz, expires_at timestamptz, photo_count integer,
  my_bid_status public.bid_status, my_bid_cents integer, customer jsonb, head_start_until timestamptz,
  in_person_quote boolean, my_visit_status text)
language sql stable security definer set search_path = '' as $$
  select r.id, c.name, c.icon, r.description, r.details, r.timing, r.preferred_date, r.zip,
         round(public.miles_between_zips(b.home_zip, r.zip)::numeric, 1), r.created_at, r.expires_at,
         (select count(*)::int from public.request_photos p where p.request_id = r.id),
         x.status, x.price_cents, public.customer_card(r.customer_id),
         case when r.head_start_until > now() then r.head_start_until end,
         r.in_person_quote, q.status
  from public.business_members m
  join public.businesses b on b.id = m.business_id
  join public.service_requests r on public.business_can_see_request(r.id, b.id)
  join public.service_categories c on c.id = r.category_id
  left join public.bids x on x.request_id = r.id and x.business_id = b.id
  left join public.quote_visits q on q.request_id = r.id and q.business_id = b.id
  where m.user_id = (select auth.uid()) and m.role in ('owner', 'manager')
    -- A job you only offered to visit leaves the board once it closes (bid-on jobs are listed under Bids).
    and (x.id is not null or (r.status = 'open' and r.expires_at > now()))
  order by r.created_at desc
  limit 300;
$$;
revoke all on function public.marketplace_feed() from public, anon;
grant execute on function public.marketplace_feed() to authenticated;

create or replace function public.marketplace_request_detail(p_request_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'id', r.id, 'status', r.status, 'category_name', c.name, 'category_icon', c.icon,
    'description', r.description, 'details', r.details, 'timing', r.timing, 'preferred_date', r.preferred_date,
    'zip', r.zip, 'miles', round(public.miles_between_zips(b.home_zip, r.zip)::numeric, 1),
    'created_at', r.created_at, 'expires_at', r.expires_at,
    'photos', coalesce((select jsonb_agg(p.storage_path order by p.created_at) from public.request_photos p where p.request_id = r.id), '[]'::jsonb),
    'business_id', b.id,
    'customer', public.customer_card(r.customer_id),
    'head_start_until', case when r.head_start_until > now() and r.status = 'open' then r.head_start_until end,
    'in_person_quote', r.in_person_quote,
    'visit', (select jsonb_build_object('id', q.id, 'status', q.status, 'availability', q.availability, 'note', q.note, 'invited_at', q.invited_at)
              from public.quote_visits q where q.request_id = r.id and q.business_id = b.id)
  )
  from public.business_members m
  join public.businesses b on b.id = m.business_id
  join public.service_requests r on r.id = p_request_id
  join public.service_categories c on c.id = r.category_id
  where m.user_id = (select auth.uid()) and m.role in ('owner', 'manager') and public.business_can_see_request(r.id, b.id)
  limit 1;
$function$;

-- ---------------------------------------------------------------------
-- Owner request 2026-12-29 (all jobs): once the chosen pro confirms, every other pro who bid (or offered a
-- quote visit) is told: "Thanks for your bid. Unfortunately, another provider was selected for this job."
-- ---------------------------------------------------------------------
create or replace function public.confirm_booking(p_booking_id uuid, p_arrival_at timestamptz)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.bookings;
  v_req public.service_requests;
  v_first text;
  v_category text;
  v_business_name text;
  v_tz text;
  v_crm uuid;
  v_job uuid;
  r record;
begin
  select * into v from public.bookings where id = p_booking_id for update;
  if v.id is null or not public.is_business_member(v.business_id) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v.status <> 'pending' then raise exception 'This job is no longer waiting for you.' using errcode = 'P0001'; end if;
  if v.confirm_by < now() then
    -- Too late: record the lapse and return it (raising an error would undo the lapse).
    perform public.lapse_booking(v.id, 'timeout');
    select * into v from public.bookings where id = p_booking_id;
    return v;
  end if;
  if p_arrival_at is null or p_arrival_at < now() - interval '30 minutes' or p_arrival_at > now() + interval '60 days' then
    raise exception 'Choose an arrival time from now on.' using errcode = 'P0001';
  end if;

  select * into v_req from public.service_requests where id = v.request_id;
  v_first := public.customer_card(v_req.customer_id) ->> 'first_name';
  select name into v_category from public.service_categories where id = v_req.category_id;
  select name, timezone into v_business_name, v_tz from public.businesses where id = v.business_id;

  -- Marketplace bookings create the customer and job for the provider on any plan (Basic included).
  -- Only the first name: the customer shares their address and any contact details in the chat.
  perform set_config('donezo.system_write', 'on', true);
  select id into v_crm from public.crm_customers where business_id = v.business_id and profile_id = v_req.customer_id;
  if v_crm is null then
    insert into public.crm_customers (business_id, full_name, source, profile_id)
    values (v.business_id, v_first, 'marketplace', v_req.customer_id)
    returning id into v_crm;
  else
    update public.crm_customers set is_archived = false where id = v_crm;
  end if;
  insert into public.jobs (business_id, customer_id, category_id, title, description, price_cents, status, source, scheduled_start)
  values (v.business_id, v_crm, v_req.category_id, v_category, v_req.description || E'\n\n' || v.scope,
          v.agreed_price_cents, 'scheduled', 'marketplace', p_arrival_at)
  returning id into v_job;

  perform set_config('donezo.system_write', 'off', true);
  update public.bookings set status = 'active', confirmed_at = now(), arrival_at = p_arrival_at, crm_customer_id = v_crm, job_id = v_job
  where id = v.id returning * into v;
  update public.service_requests set status = 'booked', booked_at = now() where id = v.request_id;

  perform public.notify(v.customer_id, 'booking_confirmed', v_business_name || ' confirmed your job',
    'Arriving ' || to_char(p_arrival_at at time zone coalesce(v_tz, 'America/Chicago'), 'Dy Mon FMDD, FMHH12:MI AM') || '. Send them your address in the chat.', '/customer');
  for r in select id, business_id from public.bids where request_id = v.request_id and id <> v.bid_id and status = 'submitted' loop
    update public.bids set status = 'closed' where id = r.id;
    perform public.notify_business(r.business_id, 'bid_closed', 'Thanks for your bid',
      'Unfortunately, another provider was selected for this job (' || v_category || ' in ' || v_req.zip || ').', '/provider/marketplace?tab=bids');
  end loop;
  -- In-person quotes: pros who offered a visit but never sent a price hear the same.
  for r in select q.business_id from public.quote_visits q
           where q.request_id = v.request_id and q.business_id <> v.business_id and q.status in ('offered', 'invited')
             and not exists (select 1 from public.bids x where x.request_id = q.request_id and x.business_id = q.business_id) loop
    perform public.notify_business(r.business_id, 'bid_closed', 'Thanks for your interest',
      'Unfortunately, another provider was selected for this job (' || v_category || ' in ' || v_req.zip || ').', '/provider/marketplace?tab=bids');
  end loop;
  return v;
end;
$$;

