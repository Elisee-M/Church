-- Scope storage policies by the organization id encoded in the object path.
--
-- Convention: "{organization_id}/..." (and, for tenant documents,
-- "{organization_id}/{tenant_id}/..."). Legacy objects that do not start with
-- a UUID keep the previous staff-wide behavior so existing files remain
-- reachable until they are migrated.

create or replace function public.storage_object_org_id(p_name text)
returns uuid
language plpgsql
immutable
set search_path = public
as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception
  when others then
    return null;
end;
$$;

create or replace function public.is_org_storage_reader(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when public.storage_object_org_id(p_name) is null then public.is_staff_user()
    else public.is_org_staff(public.storage_object_org_id(p_name))
  end;
$$;

create or replace function public.is_org_storage_writer(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when public.storage_object_org_id(p_name) is null then public.is_staff_user()
    else (
      public.is_org_manager(public.storage_object_org_id(p_name))
      or public.can_manage_finances(public.storage_object_org_id(p_name))
    )
  end;
$$;

revoke all on function public.storage_object_org_id(text) from public;
revoke all on function public.is_org_storage_reader(text) from public;
revoke all on function public.is_org_storage_writer(text) from public;
grant execute on function public.storage_object_org_id(text) to authenticated;
grant execute on function public.is_org_storage_reader(text) to authenticated;
grant execute on function public.is_org_storage_writer(text) to authenticated;

drop policy if exists "staff_read_documents" on storage.objects;
drop policy if exists "staff_write_documents" on storage.objects;
drop policy if exists "staff_update_documents" on storage.objects;
drop policy if exists "staff_delete_documents" on storage.objects;
drop policy if exists "tenant_read_own_documents" on storage.objects;
drop policy if exists "tenant_upload_own_documents" on storage.objects;

create policy "staff_read_documents"
on storage.objects for select to authenticated
using (
  bucket_id in ('tenant-documents','agreement-documents','payment-proofs','receipts','ebm-documents','expense-documents')
  and public.is_org_storage_reader(name)
);

create policy "staff_write_documents"
on storage.objects for insert to authenticated
with check (
  bucket_id in ('tenant-documents','agreement-documents','payment-proofs','receipts','ebm-documents','expense-documents')
  and public.is_org_storage_writer(name)
);

create policy "staff_update_documents"
on storage.objects for update to authenticated
using (
  bucket_id in ('tenant-documents','agreement-documents','payment-proofs','receipts','ebm-documents','expense-documents')
  and public.is_org_storage_writer(name)
)
with check (
  bucket_id in ('tenant-documents','agreement-documents','payment-proofs','receipts','ebm-documents','expense-documents')
  and public.is_org_storage_writer(name)
);

create policy "staff_delete_documents"
on storage.objects for delete to authenticated
using (
  bucket_id in ('tenant-documents','agreement-documents','payment-proofs','receipts','ebm-documents','expense-documents')
  and public.is_org_storage_writer(name)
);

create policy "tenant_read_own_documents"
on storage.objects for select to authenticated
using (
  bucket_id in ('tenant-documents','agreement-documents','payment-proofs','receipts','ebm-documents')
  and exists (
    select 1
    from public.tenants t
    where t.linked_user_id = auth.uid()
      and position('/' || t.id::text || '/' in '/' || name || '/') > 0
      and (
        public.storage_object_org_id(name) is null
        or t.organization_id = public.storage_object_org_id(name)
      )
  )
);

create policy "tenant_upload_own_documents"
on storage.objects for insert to authenticated
with check (
  bucket_id in ('tenant-documents','payment-proofs')
  and exists (
    select 1
    from public.tenants t
    where t.linked_user_id = auth.uid()
      and position('/' || t.id::text || '/' in '/' || name || '/') > 0
      and (
        public.storage_object_org_id(name) is null
        or t.organization_id = public.storage_object_org_id(name)
      )
  )
);
