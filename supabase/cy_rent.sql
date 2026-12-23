begin;

create table if not exists public.cy_rent_listings (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 3 and 100),
  description text not null check (char_length(trim(description)) between 10 and 1200),
  location text not null check (char_length(trim(location)) between 2 and 120),
  price_fcfa integer not null check (price_fcfa > 0),
  image_url text not null,
  image_path text not null unique,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists cy_rent_listings_published_created_idx
  on public.cy_rent_listings (is_published, created_at desc);

alter table public.cy_rent_listings enable row level security;

drop policy if exists "CY-rent published listings are public" on public.cy_rent_listings;
create policy "CY-rent published listings are public"
on public.cy_rent_listings
for select to anon, authenticated
using (is_published);

drop policy if exists "CY-rent admins read all listings" on public.cy_rent_listings;
create policy "CY-rent admins read all listings"
on public.cy_rent_listings
for select to authenticated
using (public.is_admin());

drop policy if exists "CY-rent admins manage listings" on public.cy_rent_listings;
create policy "CY-rent admins manage listings"
on public.cy_rent_listings
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

grant select on public.cy_rent_listings to anon, authenticated;
grant insert, update, delete on public.cy_rent_listings to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cy-rent-listings',
  'cy-rent-listings',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "CY-rent listing images are public" on storage.objects;
create policy "CY-rent listing images are public"
on storage.objects
for select to anon, authenticated
using (bucket_id = 'cy-rent-listings');

drop policy if exists "CY-rent admins upload listing images" on storage.objects;
create policy "CY-rent admins upload listing images"
on storage.objects
for insert to authenticated
with check (bucket_id = 'cy-rent-listings' and public.is_admin());

drop policy if exists "CY-rent admins update listing images" on storage.objects;
create policy "CY-rent admins update listing images"
on storage.objects
for update to authenticated
using (bucket_id = 'cy-rent-listings' and public.is_admin())
with check (bucket_id = 'cy-rent-listings' and public.is_admin());

drop policy if exists "CY-rent admins delete listing images" on storage.objects;
create policy "CY-rent admins delete listing images"
on storage.objects
for delete to authenticated
using (bucket_id = 'cy-rent-listings' and public.is_admin());

commit;
