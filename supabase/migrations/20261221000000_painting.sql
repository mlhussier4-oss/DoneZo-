-- Owner request 2026-12-29: add Painting, with a short tap-to-answer list (inside or outside, what to paint,
-- how many rooms, home size, stories, paint). Regular bids only: in-person quotes stay turf-only (owner decision).
-- Pros choose it on their Marketplace profile (it isn't switched on for everyone).
insert into public.service_categories (slug, name, description, icon, sort_order, is_active, default_on, allows_in_person_quote)
values ('painting', 'Painting', 'Interior and exterior painting: rooms, ceilings, trim, doors, cabinets, siding, fences and decks.',
        'paint-roller', 8, true, false, false)
on conflict (slug) do update set name = excluded.name, description = excluded.description, icon = excluded.icon,
  sort_order = excluded.sort_order, is_active = true, allows_in_person_quote = false;

update public.service_categories set sort_order = 9 where slug = 'moving';
