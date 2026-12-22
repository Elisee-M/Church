-- Move the platform-superadmin role to the new system owner.
--
-- Apply supabase/migrations/20261211000000_platform_superadmin.sql first.
-- The new account must exist before this runs. Organization memberships are
-- not touched: eliseemugiraneza4@gmail.com stays an admin of their existing organization.

insert into public.platform_admins (user_id)
select id
from auth.users
where lower(email) = lower('mugiranezaelisee0@gmail.com')
on conflict (user_id) do nothing;

-- Retire the old platform role only after the new account exists, so a typo
-- cannot leave the system without a superadmin.
delete from public.platform_admins
where user_id = (
    select id from auth.users
    where lower(email) = lower('eliseemugiraneza4@gmail.com')
  )
  and exists (
    select 1 from auth.users
    where lower(email) = lower('mugiranezaelisee0@gmail.com')
  );

-- Check the result:
-- select u.email, pa.created_at
-- from public.platform_admins pa
-- join auth.users u on u.id = pa.user_id;
