-- Owner request 2026-12-30: "Lawn mowing" becomes "Landscaping" (same category, so pros' services, jobs
-- and history carry over). The post-a-job screen now lists the most common landscaping jobs to pick from.
update public.service_categories
   set name = 'Landscaping',
       description = 'Mowing, hedges, mulch, leaf cleanup, flower beds, sod, tree trimming and more.'
 where slug = 'lawn-mowing';
