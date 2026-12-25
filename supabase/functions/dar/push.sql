create table public.push_devices (
 session_id uuid primary key references auth.sessions(id) on delete cascade,
 uid uuid not null references auth.users(id) on delete cascade,
 token text unique not null
);
create index devices_uid on public.push_devices(uid);
alter table public.push_devices enable row level security;
revoke all on public.push_devices from anon,authenticated;
grant select,insert,update,delete on public.push_devices to service_role;
