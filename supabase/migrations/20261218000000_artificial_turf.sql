-- Owner request 2026-12-05: bring turf back as "Artificial turf" (popular in Texas), with a few quick questions so
-- pros can bid accurately. The old category is reactivated rather than recreated, so earlier jobs keep their history.
-- Pros choose it on their Marketplace profile (it isn't switched on for everyone).
update public.service_categories
set is_active = true,
    name = 'Artificial turf',
    description = 'Artificial turf for yards, pet areas and putting greens, including removing old grass.',
    icon = 'land-plot',
    sort_order = 7
where slug = 'turf-installation';

update public.service_categories set sort_order = 8 where slug = 'moving';
