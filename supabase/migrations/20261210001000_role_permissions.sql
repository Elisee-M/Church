-- Role permissions for the expanded app_role enum.
--
-- Role model:
--   admin           full organization administrator
--   accountant      financial operations (invoices, payments, expenses, reports)
--   property_manager property/tenant/agreement operations
--   viewer          read-only staff access
--   tenant          tenant portal
--
-- Helper functions compare `role::text` so this file is safe to run in the same
-- transaction as the enum expansion and from the consolidated setup script.

create or replace function public.is_org_manager(p_org_id uuid)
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
  select exists (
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
  select exists (
    select 1
    from public.user_roles ur
    where ur.organization_id = p_org_id
      and ur.user_id = auth.uid()
      and ur.role::text in ('admin', 'accountant', 'property_manager', 'viewer')
  );
$$;

revoke all on function public.is_org_manager(uuid) from public;
revoke all on function public.can_manage_finances(uuid) from public;
revoke all on function public.is_org_staff(uuid) from public;
grant execute on function public.is_org_manager(uuid) to authenticated;
grant execute on function public.can_manage_finances(uuid) to authenticated;
grant execute on function public.is_org_staff(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Profiles: every staff member sharing the organization can read the directory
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
      and me.role::text in ('admin', 'accountant', 'property_manager', 'viewer')
      and them.user_id = profiles.id
  )
);

-- ---------------------------------------------------------------------------
-- Buildings, floors, spaces: managers can write
-- ---------------------------------------------------------------------------
drop policy if exists "buildings_admin_manage" on public.buildings;
drop policy if exists "buildings_admin_update" on public.buildings;
drop policy if exists "buildings_admin_delete" on public.buildings;
create policy "buildings_admin_manage" on public.buildings for insert to authenticated
with check (public.is_org_manager(organization_id));
create policy "buildings_admin_update" on public.buildings for update to authenticated
using (public.is_org_manager(organization_id))
with check (public.is_org_manager(organization_id));
create policy "buildings_admin_delete" on public.buildings for delete to authenticated
using (public.is_org_manager(organization_id));

drop policy if exists "floors_admin_insert" on public.floors;
drop policy if exists "floors_admin_update" on public.floors;
drop policy if exists "floors_admin_delete" on public.floors;
create policy "floors_admin_insert" on public.floors for insert to authenticated
with check (exists (
  select 1 from public.buildings b
  where b.id = building_id and public.is_org_manager(b.organization_id)
));
create policy "floors_admin_update" on public.floors for update to authenticated
using (exists (
  select 1 from public.buildings b
  where b.id = building_id and public.is_org_manager(b.organization_id)
))
with check (exists (
  select 1 from public.buildings b
  where b.id = building_id and public.is_org_manager(b.organization_id)
));
create policy "floors_admin_delete" on public.floors for delete to authenticated
using (exists (
  select 1 from public.buildings b
  where b.id = building_id and public.is_org_manager(b.organization_id)
));

drop policy if exists "spaces_admin_insert" on public.spaces;
drop policy if exists "spaces_admin_update" on public.spaces;
drop policy if exists "spaces_admin_delete" on public.spaces;
create policy "spaces_admin_insert" on public.spaces for insert to authenticated
with check (public.is_org_manager(organization_id));
create policy "spaces_admin_update" on public.spaces for update to authenticated
using (public.is_org_manager(organization_id))
with check (public.is_org_manager(organization_id));
create policy "spaces_admin_delete" on public.spaces for delete to authenticated
using (public.is_org_manager(organization_id));

-- ---------------------------------------------------------------------------
-- Tenants and agreements: managers can write
-- ---------------------------------------------------------------------------
drop policy if exists "tenants_admin_insert" on public.tenants;
drop policy if exists "tenants_admin_update" on public.tenants;
drop policy if exists "tenants_admin_delete" on public.tenants;
create policy "tenants_admin_insert" on public.tenants for insert to authenticated
with check (public.is_org_manager(organization_id));
create policy "tenants_admin_update" on public.tenants for update to authenticated
using (public.is_org_manager(organization_id))
with check (public.is_org_manager(organization_id));
create policy "tenants_admin_delete" on public.tenants for delete to authenticated
using (public.is_org_manager(organization_id));

drop policy if exists "rental_agreements_admin_insert" on public.rental_agreements;
drop policy if exists "rental_agreements_admin_update" on public.rental_agreements;
drop policy if exists "rental_agreements_admin_delete" on public.rental_agreements;
create policy "rental_agreements_admin_insert" on public.rental_agreements for insert to authenticated
with check (public.is_org_manager(organization_id));
create policy "rental_agreements_admin_update" on public.rental_agreements for update to authenticated
using (public.is_org_manager(organization_id))
with check (public.is_org_manager(organization_id));
create policy "rental_agreements_admin_delete" on public.rental_agreements for delete to authenticated
using (public.is_org_manager(organization_id));

drop policy if exists "agreement_spaces_admin_insert" on public.agreement_spaces;
drop policy if exists "agreement_spaces_admin_update" on public.agreement_spaces;
drop policy if exists "agreement_spaces_admin_delete" on public.agreement_spaces;
create policy "agreement_spaces_admin_insert" on public.agreement_spaces for insert to authenticated
with check (exists (
  select 1 from public.rental_agreements ra
  where ra.id = agreement_id and public.is_org_manager(ra.organization_id)
));
create policy "agreement_spaces_admin_update" on public.agreement_spaces for update to authenticated
using (exists (
  select 1 from public.rental_agreements ra
  where ra.id = agreement_id and public.is_org_manager(ra.organization_id)
))
with check (exists (
  select 1 from public.rental_agreements ra
  where ra.id = agreement_id and public.is_org_manager(ra.organization_id)
));
create policy "agreement_spaces_admin_delete" on public.agreement_spaces for delete to authenticated
using (exists (
  select 1 from public.rental_agreements ra
  where ra.id = agreement_id and public.is_org_manager(ra.organization_id)
));

-- ---------------------------------------------------------------------------
-- Financial records: administrators and accountants can write
-- ---------------------------------------------------------------------------
drop policy if exists "invoices_admin_insert" on public.invoices;
drop policy if exists "invoices_admin_update" on public.invoices;
drop policy if exists "invoices_admin_delete" on public.invoices;
create policy "invoices_admin_insert" on public.invoices for insert to authenticated
with check (public.can_manage_finances(organization_id));
create policy "invoices_admin_update" on public.invoices for update to authenticated
using (public.can_manage_finances(organization_id))
with check (public.can_manage_finances(organization_id));
create policy "invoices_admin_delete" on public.invoices for delete to authenticated
using (public.can_manage_finances(organization_id));

drop policy if exists "invoice_items_admin_insert" on public.invoice_items;
drop policy if exists "invoice_items_admin_update" on public.invoice_items;
drop policy if exists "invoice_items_admin_delete" on public.invoice_items;
create policy "invoice_items_admin_insert" on public.invoice_items for insert to authenticated
with check (exists (
  select 1 from public.invoices i
  where i.id = invoice_id and public.can_manage_finances(i.organization_id)
));
create policy "invoice_items_admin_update" on public.invoice_items for update to authenticated
using (exists (
  select 1 from public.invoices i
  where i.id = invoice_id and public.can_manage_finances(i.organization_id)
))
with check (exists (
  select 1 from public.invoices i
  where i.id = invoice_id and public.can_manage_finances(i.organization_id)
));
create policy "invoice_items_admin_delete" on public.invoice_items for delete to authenticated
using (exists (
  select 1 from public.invoices i
  where i.id = invoice_id and public.can_manage_finances(i.organization_id)
));

drop policy if exists "payments_staff_insert" on public.payments;
drop policy if exists "payments_staff_update" on public.payments;
create policy "payments_staff_insert" on public.payments for insert to authenticated
with check (public.can_manage_finances(organization_id));
create policy "payments_staff_update" on public.payments for update to authenticated
using (public.can_manage_finances(organization_id))
with check (public.can_manage_finances(organization_id));

drop policy if exists "receipts_staff_insert" on public.receipts;
drop policy if exists "receipts_staff_update" on public.receipts;
create policy "receipts_staff_insert" on public.receipts for insert to authenticated
with check (exists (
  select 1 from public.payments p
  where p.id = payment_id and public.can_manage_finances(p.organization_id)
));
create policy "receipts_staff_update" on public.receipts for update to authenticated
using (exists (
  select 1 from public.payments p
  where p.id = payment_id and public.can_manage_finances(p.organization_id)
))
with check (exists (
  select 1 from public.payments p
  where p.id = payment_id and public.can_manage_finances(p.organization_id)
));

drop policy if exists "ebm_records_staff_insert" on public.ebm_records;
drop policy if exists "ebm_records_staff_update" on public.ebm_records;
drop policy if exists "ebm_records_admin_delete" on public.ebm_records;
create policy "ebm_records_staff_insert" on public.ebm_records for insert to authenticated
with check (public.can_manage_finances(organization_id));
create policy "ebm_records_staff_update" on public.ebm_records for update to authenticated
using (public.can_manage_finances(organization_id))
with check (public.can_manage_finances(organization_id));
create policy "ebm_records_admin_delete" on public.ebm_records for delete to authenticated
using (public.can_manage_finances(organization_id));

drop policy if exists "expense_categories_admin_insert" on public.expense_categories;
drop policy if exists "expense_categories_admin_update" on public.expense_categories;
drop policy if exists "expense_categories_admin_delete" on public.expense_categories;
create policy "expense_categories_admin_insert" on public.expense_categories for insert to authenticated
with check (public.can_manage_finances(organization_id));
create policy "expense_categories_admin_update" on public.expense_categories for update to authenticated
using (public.can_manage_finances(organization_id))
with check (public.can_manage_finances(organization_id));
create policy "expense_categories_admin_delete" on public.expense_categories for delete to authenticated
using (public.can_manage_finances(organization_id));

drop policy if exists "expenses_staff_insert" on public.expenses;
drop policy if exists "expenses_staff_update" on public.expenses;
drop policy if exists "expenses_admin_delete" on public.expenses;
create policy "expenses_staff_insert" on public.expenses for insert to authenticated
with check (public.can_manage_finances(organization_id));
create policy "expenses_staff_update" on public.expenses for update to authenticated
using (public.can_manage_finances(organization_id))
with check (public.can_manage_finances(organization_id));
create policy "expenses_admin_delete" on public.expenses for delete to authenticated
using (public.can_manage_finances(organization_id));

-- ---------------------------------------------------------------------------
-- Mutating RPCs use the narrower permission helpers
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

  if not public.is_org_manager(v_org_id) then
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

  if not public.can_manage_finances(v_payment.organization_id) then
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

  if not public.can_manage_finances(v_src.organization_id) then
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

-- generate_monthly_invoices keeps its full body from the multi-organization
-- migration; only the authorization check changes.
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

  if not public.can_manage_finances(p_organization_id) then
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
