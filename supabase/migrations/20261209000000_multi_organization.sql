-- Multi-organization foundation
--
-- A single Supabase project hosts many organizations. A user may belong to
-- several organizations with a different role in each one. This migration:
--   1. allows one auth user to be linked to a tenant in multiple organizations
--   2. makes profile visibility organization-aware
--   3. attaches audit logs and notifications to an organization
--   4. authorizes every mutating RPC against the record's organization
--   5. revokes direct execution of internal helpers from anon/public

-- ---------------------------------------------------------------------------
-- Membership helper
-- ---------------------------------------------------------------------------
create or replace function public.is_org_member(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.organization_id = p_org_id
      and ur.user_id = auth.uid()
  );
$$;

revoke all on function public.is_org_member(uuid) from public;
grant execute on function public.is_org_member(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Profiles: staff may only see users who share one of their organizations
-- ---------------------------------------------------------------------------
drop policy if exists "profiles_select_self_or_staff" on public.profiles;

create policy "profiles_select_self_or_staff"
on public.profiles for select to authenticated
using (
  id = auth.uid()
  or exists (
    select 1
    from public.user_roles me
    join public.user_roles them
      on them.organization_id = me.organization_id
    where me.user_id = auth.uid()
      and me.role in ('admin', 'accountant')
      and them.user_id = profiles.id
  )
);

-- ---------------------------------------------------------------------------
-- Tenants: one login may be a tenant in more than one organization
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conrelid = 'public.tenants'::regclass
      and conname = 'tenants_linked_user_id_key'
  ) then
    alter table public.tenants drop constraint tenants_linked_user_id_key;
  end if;
end $$;

create unique index if not exists tenants_org_linked_user_uidx
  on public.tenants(organization_id, linked_user_id)
  where linked_user_id is not null;

-- ---------------------------------------------------------------------------
-- Organization-aware audit logs and notifications
-- ---------------------------------------------------------------------------
alter table public.audit_logs
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

alter table public.notifications
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

create index if not exists audit_logs_org_idx on public.audit_logs(organization_id, created_at desc);
create index if not exists notifications_org_idx on public.notifications(organization_id, created_at desc);

-- Backfill audit history for the entity types the application logs today.
update public.audit_logs a
set organization_id = coalesce(
  case a.entity_type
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
)
where a.organization_id is null;

drop policy if exists "audit_logs_select_staff" on public.audit_logs;
create policy "audit_logs_select_staff"
on public.audit_logs for select to authenticated
using (organization_id is not null and public.is_org_staff(organization_id));

drop policy if exists "audit_logs_insert_staff" on public.audit_logs;
create policy "audit_logs_insert_staff"
on public.audit_logs for insert to authenticated
with check (organization_id is not null and public.is_org_staff(organization_id));

-- ---------------------------------------------------------------------------
-- Audit helper: derive the organization from the related entity
-- ---------------------------------------------------------------------------
create or replace function public.log_audit(
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_old jsonb default null,
  p_new jsonb default null,
  p_reason text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_org_id uuid;
begin
  v_org_id := case p_entity_type
    when 'invoice' then (select i.organization_id from public.invoices i where i.id = p_entity_id)
    when 'payment' then (select p.organization_id from public.payments p where p.id = p_entity_id)
    when 'tenant' then (select t.organization_id from public.tenants t where t.id = p_entity_id)
    when 'agreement' then (select ra.organization_id from public.rental_agreements ra where ra.id = p_entity_id)
    when 'rental_agreement' then (select ra.organization_id from public.rental_agreements ra where ra.id = p_entity_id)
    when 'expense' then (select e.organization_id from public.expenses e where e.id = p_entity_id)
    when 'building' then (select b.organization_id from public.buildings b where b.id = p_entity_id)
    when 'space' then (select s.organization_id from public.spaces s where s.id = p_entity_id)
    when 'ebm_record' then (select er.organization_id from public.ebm_records er where er.id = p_entity_id)
    when 'receipt' then (
      select p.organization_id
      from public.receipts r
      join public.payments p on p.id = r.payment_id
      where r.id = p_entity_id
    )
    else null
  end;

  insert into public.audit_logs (
    organization_id, actor_user_id, action, entity_type, entity_id, old_values, new_values, reason
  )
  values (
    v_org_id, auth.uid(), p_action, p_entity_type, p_entity_id, p_old, p_new, p_reason
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.log_audit(text, text, uuid, jsonb, jsonb, text) from public;
revoke all on function public.log_audit(text, text, uuid, jsonb, jsonb, text) from anon;
grant execute on function public.log_audit(text, text, uuid, jsonb, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------------
-- delete_tenant_cascade: admin of the tenant's organization only
-- ---------------------------------------------------------------------------
create or replace function public.delete_tenant_cascade(p_tenant_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid;
begin
  select t.organization_id into v_org_id
  from public.tenants t
  where t.id = p_tenant_id;

  if v_org_id is null then
    raise exception 'Tenant not found.';
  end if;

  if not public.is_org_admin(v_org_id) then
    raise exception 'Not authorized to delete tenants in this organization.';
  end if;

  delete from public.receipts
  where payment_id in (select id from public.payments where tenant_id = p_tenant_id);

  delete from public.ebm_records where tenant_id = p_tenant_id;
  delete from public.payments where tenant_id = p_tenant_id;

  delete from public.invoice_items
  where invoice_id in (select id from public.invoices where tenant_id = p_tenant_id);
  delete from public.invoices where tenant_id = p_tenant_id;

  update public.spaces
  set occupancy_status = 'vacant'
  where id in (
    select asp.space_id
    from public.agreement_spaces asp
    join public.rental_agreements ra on ra.id = asp.agreement_id
    where ra.tenant_id = p_tenant_id and asp.space_id is not null
  );

  delete from public.agreement_spaces
  where agreement_id in (select id from public.rental_agreements where tenant_id = p_tenant_id);

  delete from public.rental_agreements where tenant_id = p_tenant_id;
  delete from public.tenants where id = p_tenant_id;
end;
$$;

revoke all on function public.delete_tenant_cascade(uuid) from public;
revoke all on function public.delete_tenant_cascade(uuid) from anon;
grant execute on function public.delete_tenant_cascade(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- generate_monthly_invoices: staff of the target organization only
-- ---------------------------------------------------------------------------
create or replace function public.generate_monthly_invoices(
  p_organization_id uuid,
  p_period_start date,
  p_period_end date,
  p_issue_date date default current_date,
  p_due_day integer default null,
  p_tenant_id uuid default null
) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_agreement record;
  v_invoice_id uuid;
  v_count integer := 0;
  v_subtotal numeric(14,2);
  v_due date;
  v_number text;
  v_seq integer;
  v_billing_day integer;
begin
  if p_period_end < p_period_start then
    raise exception 'Billing period end must be on or after start.';
  end if;

  if not public.is_org_staff(p_organization_id) then
    raise exception 'Not authorized to generate invoices for this organization.';
  end if;

  if p_tenant_id is not null and not exists (
    select 1 from public.tenants t
    where t.id = p_tenant_id and t.organization_id = p_organization_id
  ) then
    raise exception 'Tenant does not belong to the target organization.';
  end if;

  for v_agreement in
    select ra.*
    from public.rental_agreements ra
    where ra.organization_id = p_organization_id
      and ra.status in ('active','expiring')
      and ra.start_date <= p_period_end
      and ra.end_date >= p_period_start
      and (p_tenant_id is null or ra.tenant_id = p_tenant_id)
  loop
    if exists (
      select 1 from public.invoices i
      where i.tenant_id = v_agreement.tenant_id
        and i.agreement_id = v_agreement.id
        and i.billing_period_start = p_period_start
        and i.billing_period_end = p_period_end
    ) then
      continue;
    end if;

    select coalesce(sum(ags.monthly_rent_amount), 0) into v_subtotal
    from public.agreement_spaces ags
    where ags.agreement_id = v_agreement.id
      and ags.start_date <= p_period_end
      and coalesce(ags.end_date, v_agreement.end_date) >= p_period_start;

    if v_subtotal <= 0 then
      continue;
    end if;

    v_billing_day := coalesce(p_due_day, v_agreement.payment_due_day, v_agreement.billing_day, 5);
    v_billing_day := least(greatest(v_billing_day, 1), 28);
    v_due := make_date(extract(year from p_period_start)::int, extract(month from p_period_start)::int, v_billing_day);
    if v_due < p_issue_date then
      v_due := p_issue_date;
    end if;

    select coalesce(max(cast(right(invoice_number, 4) as integer)), 0) + 1 into v_seq
    from public.invoices
    where organization_id = p_organization_id
      and billing_period_start = p_period_start
      and billing_period_end = p_period_end
      and invoice_number ~ '-[0-9]{4}$';
    v_number := 'INV-' || to_char(p_period_start, 'YYYYMM') || '-' || lpad(v_seq::text, 4, '0');

    insert into public.invoices (
      organization_id, tenant_id, agreement_id, invoice_number, issue_date, due_date,
      billing_period_start, billing_period_end, subtotal, penalty_amount, total_amount,
      amount_paid, balance_due, status, created_by
    ) values (
      p_organization_id, v_agreement.tenant_id, v_agreement.id, v_number, p_issue_date, v_due,
      p_period_start, p_period_end, v_subtotal, 0, v_subtotal,
      0, v_subtotal, 'issued', auth.uid()
    ) returning id into v_invoice_id;

    insert into public.invoice_items (invoice_id, space_id, description, quantity, unit_price, total)
    select v_invoice_id, ags.space_id,
           case
             when ags.label is not null and btrim(ags.label) <> ''
               then 'Monthly rent - ' || ags.label
             when sp.space_code is not null or sp.name is not null
               then 'Monthly rent - ' || coalesce(sp.space_code, '') || ' ' || coalesce(sp.name, '')
             else 'Monthly rent'
           end,
           1, ags.monthly_rent_amount, ags.monthly_rent_amount
    from public.agreement_spaces ags
    left join public.spaces sp on sp.id = ags.space_id
    where ags.agreement_id = v_agreement.id
      and ags.start_date <= p_period_end
      and coalesce(ags.end_date, v_agreement.end_date) >= p_period_start;

    perform public.recalculate_invoice(v_invoice_id);
    perform public.log_audit('invoice_generated', 'invoice', v_invoice_id, null,
      jsonb_build_object('agreement_id', v_agreement.id, 'period_start', p_period_start, 'period_end', p_period_end),
      'Monthly invoice generation');
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.generate_monthly_invoices(uuid, date, date, date, integer, uuid) from public;
revoke all on function public.generate_monthly_invoices(uuid, date, date, date, integer, uuid) from anon;
grant execute on function public.generate_monthly_invoices(uuid, date, date, date, integer, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- verify_payment: staff of the payment's organization only
-- ---------------------------------------------------------------------------
create or replace function public.verify_payment(
  p_payment_id uuid,
  p_approve boolean,
  p_reason text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
  v_actor uuid;
begin
  v_actor := auth.uid();

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found.';
  end if;

  if not public.is_org_staff(v_payment.organization_id) then
    raise exception 'Not authorized to verify payments in this organization.';
  end if;

  if p_approve then
    if v_payment.payment_status not in ('pending','under_review') then
      raise exception 'Only pending or under-review payments can be approved.';
    end if;
    update public.payments
    set payment_status = 'successful',
        verified_by = v_actor,
        verified_at = now(),
        payment_date = coalesce(payment_date, now()),
        notes = case when p_reason is null or trim(p_reason) = '' then notes
                     else coalesce(notes,'') || case when notes is null or notes = '' then '' else E'\n' end || trim(p_reason) end,
        updated_at = now()
    where id = p_payment_id;
    perform public.log_audit('payment_verified', 'payment', p_payment_id, to_jsonb(v_payment),
      jsonb_build_object('payment_status','successful','verified_by',v_actor), p_reason);
  else
    if v_payment.payment_status = 'successful' then
      raise exception 'Successful payments must be corrected, not rejected.';
    end if;
    update public.payments
    set payment_status = 'failed',
        verified_by = v_actor,
        verified_at = now(),
        notes = case when p_reason is null or trim(p_reason) = '' then notes
                     else coalesce(notes,'') || case when notes is null or notes = '' then '' else E'\n' end || 'Rejected: ' || trim(p_reason) end,
        updated_at = now()
    where id = p_payment_id;
    perform public.log_audit('payment_rejected', 'payment', p_payment_id, to_jsonb(v_payment),
      jsonb_build_object('payment_status','failed','verified_by',v_actor), p_reason);
  end if;

  perform public.recalculate_invoice(v_payment.invoice_id);
end;
$$;

revoke all on function public.verify_payment(uuid, boolean, text) from public;
revoke all on function public.verify_payment(uuid, boolean, text) from anon;
grant execute on function public.verify_payment(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------
-- correct_payment: staff of the payment's organization only
-- ---------------------------------------------------------------------------
create or replace function public.correct_payment(
  p_payment_id uuid,
  p_reason text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_src public.payments%rowtype;
  v_actor uuid;
begin
  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'A reason is required for payment corrections.';
  end if;

  v_actor := auth.uid();

  select * into v_src from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found.';
  end if;

  if not public.is_org_staff(v_src.organization_id) then
    raise exception 'Not authorized to correct payments in this organization.';
  end if;

  if v_src.payment_status <> 'successful' then
    raise exception 'Only successful payments can be corrected.';
  end if;

  perform set_config('app.allow_payment_correction', 'on', true);
  update public.payments
  set payment_status = 'cancelled',
      notes = coalesce(notes, '') || case when notes is null or notes = '' then '' else E'\n' end
              || '[Correction ' || now()::text || '] ' || trim(p_reason),
      updated_at = now()
  where id = p_payment_id;
  perform set_config('app.allow_payment_correction', 'off', true);

  perform public.log_audit(
    'payment_corrected',
    'payment',
    p_payment_id,
    to_jsonb(v_src),
    jsonb_build_object('payment_status', 'cancelled', 'reason', trim(p_reason)),
    trim(p_reason)
  );
  perform public.recalculate_invoice(v_src.invoice_id);
end;
$$;

revoke all on function public.correct_payment(uuid, text) from public;
revoke all on function public.correct_payment(uuid, text) from anon;
grant execute on function public.correct_payment(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Internal helpers should not be callable directly by API clients
-- ---------------------------------------------------------------------------
revoke all on function public.recalculate_invoice(uuid) from public;
revoke all on function public.recalculate_invoice(uuid) from anon;
revoke all on function public.recalculate_invoice(uuid) from authenticated;
