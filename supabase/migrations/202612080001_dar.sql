-- Profiles contain private contact information. Public listings expose only listing data.
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  given_names text not null check (length(trim(given_names)) between 1 and 80),
  family_name text not null check (length(trim(family_name)) between 1 and 80),
  phone text not null check (phone ~ '^\+?[0-9]{8,15}$')
);
create table public.listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (length(trim(title)) between 1 and 150),
  description text not null,
  monthly_rent integer not null check (monthly_rent > 0),
  city text not null, neighborhood text not null, property_type text not null,
  bedrooms integer not null check (bedrooms >= 0),
  rented boolean not null default false,
  created_at timestamptz not null default now()
);
create index listings_search on public.listings(city, monthly_rent) where not rented;
create table public.favorites (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  listing_id uuid not null references public.listings on delete cascade,
  primary key(user_id,listing_id)
);
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings on delete cascade,
  renter_id uuid not null references auth.users on delete cascade,
  sender_id uuid not null default auth.uid() references auth.users on delete cascade,
  body text not null check(length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index messages_thread on public.messages(listing_id,renter_id,created_at);
alter table public.profiles enable row level security;
alter table public.listings enable row level security;
alter table public.favorites enable row level security;
alter table public.messages enable row level security;
revoke all on public.profiles, public.listings, public.favorites, public.messages from public, anon, authenticated;
grant select,insert,update on public.profiles to authenticated;
grant select on public.listings to anon,authenticated;
grant insert,update,delete on public.listings to authenticated;
grant select,insert,delete on public.favorites to authenticated;
grant select,insert on public.messages to authenticated;
create policy own_profile on public.profiles to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy browse on public.listings for select using(not rented or owner_id=auth.uid());
create policy manage_listings on public.listings to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create policy own_favorites on public.favorites to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy read_messages on public.messages for select to authenticated using(
  renter_id=auth.uid() or exists(select 1 from public.listings l where l.id=listing_id and l.owner_id=auth.uid())
);
create policy send_messages on public.messages for insert to authenticated with check(
  sender_id=auth.uid() and exists(select 1 from public.listings l where l.id=listing_id and renter_id<>l.owner_id and
  (auth.uid()=l.owner_id or (auth.uid()=renter_id and not l.rented)))
);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('dar-avatars','dar-avatars',false,5242880,array['image/jpeg','image/png','image/webp']),
('dar-homes','dar-homes',true,5242880,array['image/jpeg','image/png','image/webp']);
create policy dar_media_owner on storage.objects to authenticated using(
  bucket_id in ('dar-avatars','dar-homes') and (storage.foldername(name))[1]=auth.uid()::text
) with check (
  bucket_id in ('dar-avatars','dar-homes') and (storage.foldername(name))[1]=auth.uid()::text
);
