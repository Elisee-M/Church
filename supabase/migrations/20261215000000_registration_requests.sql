-- Public registration requests reviewed by a platform superadmin.

create table if not exists public.registration_requests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  phone text not null check (char_length(btrim(phone)) between 7 and 30),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists registration_requests_status_idx
  on public.registration_requests(status, created_at desc);

alter table public.registration_requests enable row level security;

drop policy if exists "registration_requests_select_superadmin"
  on public.registration_requests;
create policy "registration_requests_select_superadmin"
on public.registration_requests for select to authenticated
using (public.is_superadmin());

drop policy if exists "registration_requests_update_superadmin"
  on public.registration_requests;
create policy "registration_requests_update_superadmin"
on public.registration_requests for update to authenticated
using (public.is_superadmin())
with check (public.is_superadmin());

-- Inserts come from the server action with the service role. There is no
-- anonymous insert policy, so the public form cannot write directly.
