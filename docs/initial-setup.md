# Initial Setup and Provisioning

## 1. Environment variables

Copy `.env.example` to `.env.local` and set:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-only; required for admin provisioning,
  invites, and creating organizations)

Optional:

- `NEXT_PUBLIC_APP_URL` (used for auth invite redirect URLs)

## 2. Apply database migrations

Apply the files in `supabase/migrations/` **in filename order** using the
Supabase SQL editor or CLI.

A regenerated `supabase/all migration.sql` is also available for fresh installs
and contains every migration in order. Regenerate it whenever a migration is
added or changed (see `docs/roadmap.md`).

For an existing database upgraded in place, run
`supabase/repair/backfill_organization_ids.sql` once to attach legacy audit and
notification rows to their organizations.

The multi-organization migration enables multiple organizations per database,
scopes profile visibility, and authorizes the mutating RPCs against the record's
organization. The role migrations add `property_manager` and `viewer` and scope
storage access by organization path.

The Phase 2 migration (`20261210003000_phase2_persistence.sql`) adds the
columns that make every settings field, expense vendor/status, agreement
deposit/penalty, payment bank/proof/cash detail, and tenant status survive a
page reload. Each value stays inside the organization that owns it.

## 3. Create the first organization and administrator

Recommended (in-app):

1. Create an auth user in Supabase (Dashboard → Authentication, or invite).
2. Sign in at `/login`.
3. If the user has no membership, the app redirects to `/onboarding`.
4. Create the organization there. The user becomes its `admin` and the
   organization's default settings row is created.

Manual alternative (`supabase/seed.example.sql` style):

1. Insert an `organizations` row and an `organization_settings` row.
2. Create the first administrator in Supabase Auth.
3. Insert a `public.user_roles` row for that user with `role = 'admin'` and the
   organization id.
4. Sign in at `/login` — middleware redirects to `/admin/dashboard`.

## 4. Multi-organization model

- `public.user_roles` is the membership table: one row per user per
  organization, with the role held **in that organization**.
- The active organization is stored in the `genzura_org_id` cookie. Middleware
  validates it against the user's memberships on every request.
- A user can switch organizations from the topbar switcher or create another
  organization from `/onboarding`.
- Every query and server action is scoped to the active organization. RLS is
  the hard security boundary; the application filter keeps workspaces from
  being merged in the UI.
- Roles are portal-specific: `admin` → `/admin`, `accountant` → `/accountant`,
  `tenant` → `/tenant`. Switching to an organization where the user has a
  different role switches portals.
- Platform superadmins are stored in `public.platform_admins`, not in
  `user_roles`. They can open every organization from the switcher, and the RLS
  helpers grant them system-wide access. After applying
  `20261211000000_platform_superadmin.sql`, promote the first one with
  `supabase/repair/promote_superadmin.sql`.

## 5. User provisioning (secure)

- Administrators can invite users from the Users workspace (server action
  using the Supabase Admin API / service role). The invited user is added to
  the **active** organization only.
- Supported database roles: `admin`, `accountant`, `property_manager`,
  `viewer`, `tenant`.
- `property_manager` can manage properties, spaces, tenants, and agreements.
- `viewer` has read-only staff access to its organization.
- `property_manager` and `viewer` use the admin portal; financial writes are
  limited to `admin` and `accountant`.
- Tenant portal access requires a `tenants` row linked via `linked_user_id` to
  the auth user **in the same organization**. A login can be a tenant in more
  than one organization.

## 6. Storage

Private buckets (configured by migration): `tenant-documents`,
`agreement-documents`, `payment-proofs`, `receipts`, `ebm-documents`,
`expense-documents`.

- Access is controlled by storage policies and RLS-aligned path conventions.
- Use signed URLs for private document access.
- Organization-path enforcement in storage policies is tracked for Phase 1.

## 7. Testing roles and RLS

- Test with separate admin/accountant/tenant users.
- Create two organizations and verify neither can see the other's buildings,
  tenants, agreements, invoices, payments, expenses, or settings.
- Verify a user who belongs to both organizations sees only the active one and
  can switch between them.
- Verify tenants cannot access other tenants' records or documents.
- Verify accountants cannot manage roles/admin accounts and cannot silently
  modify confirmed payments.
