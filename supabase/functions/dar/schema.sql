create table public.homes (
 id int generated always as identity(start 101) primary key,
 owner uuid default auth.uid() references auth.users on delete cascade not null,
 name text not null, title text not null, "desc" text not null, area text not null, city text not null, type text not null,
 price int check(price>0) not null, rooms int check(rooms>0) not null,
 coordinate jsonb not null, pics text[] not null, rented boolean default false not null
);
create table public.saved(uid uuid default auth.uid() references auth.users on delete cascade,listing int,primary key(uid,listing));
create table public.chats(id int generated always as identity primary key,listing int references homes on delete cascade not null,
 renter uuid references auth.users on delete cascade not null,owner uuid references auth.users on delete cascade not null,
 renter_name text not null, owner_name text not null,title text not null, unique(listing,renter));
create table public.notes(id bigint generated always as identity primary key,thread int references chats on delete cascade not null,
 sender uuid references auth.users on delete cascade not null,body text check(length(body) between 1 and 4000) not null,sent timestamptz default now());
create index notes_thread on notes(thread);
create index chats_owner on chats(owner);
create index chats_renter on chats(renter);
create index homes_owner on homes(owner);
alter table homes enable row level security;
alter table saved enable row level security;
alter table chats enable row level security;
alter table notes enable row level security;
revoke all on homes,saved,chats,notes from anon,authenticated;
grant all on homes,saved,chats,notes to service_role;
grant usage,select on sequence homes_id_seq,chats_id_seq,notes_id_seq to service_role;
grant select on chats,notes to authenticated;
create policy participants on chats for select to authenticated using ((select auth.uid()) in (owner,renter));
create policy recipients on notes for select to authenticated using (exists(select 1 from chats where chats.id=notes.thread and (select auth.uid()) in (chats.owner,chats.renter)));
alter publication supabase_realtime add table notes;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('dar','dar',false,5000000,array['image/jpeg']);
