-- Owner request 2026-12-05: homeowners see a pro's full profile right on each bid ("Quick look"): about text,
-- website, more work photos and the latest reviews with photos. Same access rule as before: only the customer
-- who posted the job sees its bids.
create or replace function public.request_bids(p_request_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', x.id, 'status', x.status, 'price_cents', x.price_cents, 'included', x.included,
    'availability', x.availability, 'exclusions', x.exclusions, 'additional_charges', x.additional_charges,
    'message', x.message, 'created_at', x.created_at,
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
  ) order by x.price_cents), '[]'::jsonb)
  from public.bids x
  join public.businesses b on b.id = x.business_id
  join public.service_requests r on r.id = x.request_id
  where x.request_id = p_request_id and r.customer_id = (select auth.uid()) and x.status in ('submitted', 'accepted');
$function$;
