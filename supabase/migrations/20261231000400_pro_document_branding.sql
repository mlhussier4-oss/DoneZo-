-- Owner request 2026-12-30: HomeHire Pro (and Priority) pros can brand their invoices and estimates: the business
-- name to print, their logo, and a signature (name and title). HomeHire Basic documents stay exactly as they are.
alter table public.businesses
  add column doc_display_name text check (doc_display_name is null or char_length(doc_display_name) between 1 and 80),
  add column doc_signer_name  text check (doc_signer_name is null or char_length(doc_signer_name) between 1 and 80),
  add column doc_signer_title text check (doc_signer_title is null or char_length(doc_signer_title) between 1 and 60);

-- Only businesses whose plan includes the business tools can set branding (enforced here, not just in the screens).
create function public.businesses_branding_pro_only()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.doc_display_name is distinct from old.doc_display_name and new.doc_display_name is not null)
     or (new.doc_signer_name is distinct from old.doc_signer_name and new.doc_signer_name is not null)
     or (new.doc_signer_title is distinct from old.doc_signer_title and new.doc_signer_title is not null) then
    if not public.business_has_crm(new.id) then
      raise exception 'Invoice branding is part of HomeHire Pro.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.businesses_branding_pro_only() from public, anon, authenticated;
create trigger businesses_branding_pro_only before update on public.businesses
  for each row execute function public.businesses_branding_pro_only();

-- The branding a document shows: only while the business is on a plan with business tools. Used inside the
-- customer link functions; not callable directly.
create function public.document_branding_for(p_business_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.business_has_crm(b.id) then jsonb_build_object(
           'display_name', b.doc_display_name, 'logo_path', b.logo_path,
           'signer_name', b.doc_signer_name, 'signer_title', b.doc_signer_title)
         else null end
  from public.businesses b where b.id = p_business_id;
$$;
revoke all on function public.document_branding_for(uuid) from public, anon, authenticated;

-- For the pro's own invoice and estimate pages: their own business only.
create function public.document_branding(p_business_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.is_business_member(p_business_id) then public.document_branding_for(p_business_id) else null end;
$$;
revoke all on function public.document_branding(uuid) from public, anon;
grant execute on function public.document_branding(uuid) to authenticated;

-- Customers' invoice and estimate links carry the branding (edited in place to keep everything else the same).
do $$
declare
  f text;
  d text;
begin
  foreach f in array array['public.get_public_invoice', 'public.get_public_estimate'] loop
    d := pg_get_functiondef(f::regproc);
    d := replace(d, $r$'business', jsonb_build_object('name', b.name, 'email', b.email, 'phone', b.phone)$r$,
                    $r$'business', jsonb_build_object('name', b.name, 'email', b.email, 'phone', b.phone, 'branding', public.document_branding_for(b.id))$r$);
    if position('document_branding_for' in d) = 0 then raise exception '% changed; update this migration', f; end if;
    execute d;
  end loop;
end $$;

grant update (doc_display_name, doc_signer_name, doc_signer_title) on public.businesses to authenticated;
