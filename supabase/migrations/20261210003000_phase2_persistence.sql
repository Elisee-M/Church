-- Phase 2: persist every field the product UI already exposes.
--
-- These columns back settings, expenses, agreements, payments and tenant status
-- that previously existed only in the browser.

-- Organization profile
alter table public.organizations
  add column if not exists city text,
  add column if not exists church_name text;

-- Organization settings
alter table public.organization_settings
  add column if not exists momo_merchant_code text,
  add column if not exists bank_name text,
  add column if not exists bank_account text,
  add column if not exists bank_account_name text,
  add column if not exists ebm_client_id text,
  add column if not exists branch_id text,
  add column if not exists auto_attach_reference boolean not null default false,
  add column if not exists invoice_footer_note text;

-- Expenses: vendor and payment status
alter table public.expenses
  add column if not exists vendor text,
  add column if not exists status text not null default 'paid'
    check (status in ('paid', 'pending'));

-- Agreements: deposit and per-agreement penalty overrides
alter table public.rental_agreements
  add column if not exists deposit_amount numeric(14,2) not null default 0
    check (deposit_amount >= 0),
  add column if not exists penalty_enabled boolean not null default false,
  add column if not exists penalty_rate_percent numeric(5,2)
    check (penalty_rate_percent between 0 and 100);

-- Payments: bank details, proof document and cash recipient
alter table public.payments
  add column if not exists bank_name text,
  add column if not exists proof_document_path text,
  add column if not exists cash_received_by text;

-- Tenants: active/inactive lifecycle
alter table public.tenants
  add column if not exists status text not null default 'active'
    check (status in ('active', 'inactive'));

create index if not exists tenants_status_idx on public.tenants(organization_id, status);
create index if not exists expenses_status_idx on public.expenses(organization_id, status);

-- Bring existing agreement rows in line with the organization defaults where
-- they have no explicit override yet.
update public.rental_agreements ra
set penalty_enabled = coalesce(os.penalty_enabled, false),
    penalty_rate_percent = case
      when os.penalty_enabled then os.penalty_rate_percent
      else 0
    end
from public.organization_settings os
where os.organization_id = ra.organization_id
  and ra.penalty_rate_percent is null;
