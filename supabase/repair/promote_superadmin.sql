-- Bootstrap the first platform superadmin.
--
-- Apply supabase/migrations/20261211000000_platform_superadmin.sql first.
-- Replace the email with the account that should watch every organization.
-- This promotes an existing account; it does not create a new login.

insert into public.platform_admins (user_id)
select id
from auth.users
where lower(email) = lower('eliseemugiraneza4@gmail.com')
on conflict (user_id) do nothing;

-- Check the result:
-- select u.email, pa.created_at
-- from public.platform_admins pa
-- join auth.users u on u.id = pa.user_id;
