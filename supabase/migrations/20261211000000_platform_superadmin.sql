-- Platform-level superadmin.
--
-- An organization role belongs to one workspace. A platform admin belongs to
-- the system and may open every organization. The role is stored separately
-- from user_roles so it never leaks into a single organization's member list.

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;

create or replace function public.is_superadmin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.platform_admins pa
    where pa.user_id = auth.uid()
  );
$$;

revoke all on function public.is_superadmin() from public;
grant execute on function public.is_superadmin() to authenticated;

drop policy if exists "platform_admins_select_self" on public.platform_admins;
create policy "platform_admins_select_self"
on public.platform_admins for select to authenticated
using (user_id = auth.uid());

drop policy if exists "platform_admins_manage" on public.platform_admins;
create policy "platform_admins_manage"
on public.platform_admins for all to authenticated
using (public.is_superadmin())
with check (public.is_superadmin());

-- Superadmins can discover every organization and its people.
drop policy if exists "organizations_select_superadmin" on public.organizations;
create policy "organizations_select_superadmin"
on public.organizations for select to authenticated
using (public.is_superadmin());

drop policy if exists "profiles_select_superadmin" on public.profiles;
create policy "profiles_select_superadmin"
on public.profiles for select to authenticated
using (public.is_superadmin());

-- Every organization-scoped helper now treats a platform admin as a member
-- with full access. The organization checks remain in place for everyone else.

create or replace function public.has_org_role(p_org_id uuid, p_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_superadmin() or exists (
    select 1
    from public.user_roles ur
    where ur.organization_id = p_org_id
      and ur.user_id = auth.uid()
      and ur.role = p_role
  );
$$;

create or replace function public.is_org_manager(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_superadmin() or exists (
    select 1
    from public.user_roles ur
    where ur.organization_id = p_org_id
      and ur.user_id = auth.uid()
      and ur.role::text in ('admin', 'property_manager')
  );
$$;

create or replace function public.can_manage_finances(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_superadmin() or exists (
    select 1
    from public.user_roles ur
    where ur.organization_id = p_org_id
      and ur.user_id = auth.uid()
      and ur.role::text in ('admin', 'accountant')
  );
$$;

create or replace function public.is_org_staff(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_superadmin() or exists (
    select 1
    from public.user_roles ur
    where ur.organization_id = p_org_id
      and ur.user_id = auth.uid()
      and ur.role::text in ('admin', 'accountant', 'property_manager', 'viewer')
  );
$$;

create or replace function public.is_staff_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_superadmin() or exists (
    select 1
    from public.user_roles ur
    where ur.user_id = auth.uid()
      and ur.role in ('admin', 'accountant')
  );
$$;

create or replace function public.is_tenant_owner(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_superadmin() or exists (
    select 1
    from public.tenants t
    where t.id = p_tenant_id
      and t.linked_user_id = auth.uid()
  );
$$;

revoke all on function public.has_org_role(uuid, public.app_role) from public;
revoke all on function public.is_org_manager(uuid) from public;
revoke all on function public.can_manage_finances(uuid) from public;
revoke all on function public.is_org_staff(uuid) from public;
revoke all on function public.is_staff_user() from public;
revoke all on function public.is_tenant_owner(uuid) from public;

grant execute on function public.has_org_role(uuid, public.app_role) to authenticated;
grant execute on function public.is_org_manager(uuid) to authenticated;
grant execute on function public.can_manage_finances(uuid) to authenticated;
grant execute on function public.is_org_staff(uuid) to authenticated;
grant execute on function public.is_staff_user() to authenticated;
grant execute on function public.is_tenant_owner(uuid) to authenticated;
