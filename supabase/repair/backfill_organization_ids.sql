-- Repair script: backfill organization_id on organization-agnostic tables.
--
-- Run manually after applying the multi-organization migrations. Safe to run
-- more than once. Rows whose related entity cannot be resolved stay null and
-- are intentionally hidden by the organization-scoped RLS policies.

-- Audit logs
update public.audit_logs a
set organization_id = case a.entity_type
  when 'invoice' then (select i.organization_id from public.invoices i where i.id = a.entity_id)
  when 'payment' then (select p.organization_id from public.payments p where p.id = a.entity_id)
  when 'tenant' then (select t.organization_id from public.tenants t where t.id = a.entity_id)
  when 'agreement' then (select ra.organization_id from public.rental_agreements ra where ra.id = a.entity_id)
  when 'rental_agreement' then (select ra.organization_id from public.rental_agreements ra where ra.id = a.entity_id)
  when 'expense' then (select e.organization_id from public.expenses e where e.id = a.entity_id)
  when 'building' then (select b.organization_id from public.buildings b where b.id = a.entity_id)
  when 'space' then (select s.organization_id from public.spaces s where s.id = a.entity_id)
  when 'ebm_record' then (select er.organization_id from public.ebm_records er where er.id = a.entity_id)
  when 'receipt' then (
    select p.organization_id
    from public.receipts r
    join public.payments p on p.id = r.payment_id
    where r.id = a.entity_id
  )
  else null
end
where a.organization_id is null;

-- Notifications (only where the related entity identifies an organization)
update public.notifications n
set organization_id = case n.related_entity_type
  when 'invoice' then (select i.organization_id from public.invoices i where i.id = n.related_entity_id)
  when 'payment' then (select p.organization_id from public.payments p where p.id = n.related_entity_id)
  when 'tenant' then (select t.organization_id from public.tenants t where t.id = n.related_entity_id)
  when 'agreement' then (select ra.organization_id from public.rental_agreements ra where ra.id = n.related_entity_id)
  when 'rental_agreement' then (select ra.organization_id from public.rental_agreements ra where ra.id = n.related_entity_id)
  when 'expense' then (select e.organization_id from public.expenses e where e.id = n.related_entity_id)
  else null
end
where n.organization_id is null
  and n.related_entity_type is not null
  and n.related_entity_id is not null;

-- If this workspace only has one organization, historical rows that point to
-- deleted records can only belong to it. This clears the last orphans after a
-- single-organization migration.
update public.audit_logs
set organization_id = (select id from public.organizations limit 1)
where organization_id is null
  and (select count(*) from public.organizations) = 1;

update public.notifications
set organization_id = (select id from public.organizations limit 1)
where organization_id is null
  and (select count(*) from public.organizations) = 1;

-- Make sure every organization has a settings row.
insert into public.organization_settings (organization_id)
select o.id
from public.organizations o
where not exists (
  select 1 from public.organization_settings s where s.organization_id = o.id
)
on conflict (organization_id) do nothing;
