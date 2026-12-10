# Genzura Roadmap

Status: living document. Update this file as phases are completed.

## Product direction

Genzura is a **multi-organization SaaS** for property and rental management.
A single Supabase project hosts many organizations (workspaces). A user may
belong to several organizations with a different role in each one, and can
switch the active organization from the portal.

Core isolation rules:

1. Every business record belongs to exactly one organization.
2. RLS must only expose a record to members of that organization.
3. Server actions must resolve the caller's **active organization** and verify
   membership/role there before writing.
4. The active organization is stored in the `genzura_org_id` cookie and is
   validated against the caller's memberships on every request.

---

## Phase 0 — Multi-organization foundation (in progress)

Goal: make the existing single-org application safe and correct for many
organizations before adding new features.

- [x] Persist the active organization (`genzura_org_id` cookie).
- [x] Resolve the active organization on the server (middleware, server
      actions, auth callback) and validate membership.
- [x] Scope role lookup to the active organization instead of "any org".
- [x] Scope every client data query and write to the active organization.
- [x] Add an organization switcher to the portal topbar.
- [x] Add an onboarding flow so a signed-in user without a membership can
      create an organization and become its first administrator.
- [x] Allow one auth user to be a tenant in more than one organization
      (`tenants.linked_user_id` is now unique per organization).
- [x] Fix profile visibility so staff only see profiles of users who share
      one of their organizations.
- [x] Fix the misaligned `Promise.all` in `fetchDatabaseFromSupabase` (19
      queries were destructured into 18 variables, shifting expenses,
      profiles, roles, notifications, audit logs, and settings).
- [x] Tenant portal resolves the linked tenant inside the active organization.
- [ ] Storage policies should enforce the organization path segment, not
      "staff in any organization" (deferred to Phase 1).
- [ ] Organization branding/logo upload and per-org invoice prefixes
      (deferred to Phase 2).

Definition of done: two organizations can exist in the same database; a user
belonging to both can switch between them; neither organization can see the
other's buildings, tenants, agreements, invoices, payments, expenses,
documents, or settings.

---

## Phase 1 — Security hardening

- [x] Authorize every `security definer` RPC against the record's
      organization (payment verification/correction, invoice generation,
      tenant cascade delete, audit logging).
- [x] Revoke `execute` from `anon`/`public` on internal RPCs; grant only to
      `authenticated` where intended.
- [x] Resolve the unsupported `Property Manager` / `Viewer` roles. Both are now
      real `app_role` values: `property_manager` writes property/tenant/
      agreement data, `viewer` is read-only staff, and both sign into the admin
      portal.
- [x] Regenerate `supabase/all migration.sql` from `supabase/migrations/`.
- [x] Fix the remaining lint errors in `src/features/tenant/tenant-pay.tsx`.
- [x] Scope storage policies by organization path.
- [x] Backfill `organization_id` on existing audit-log and notification rows.
- [x] Add `supabase/repair/backfill_organization_ids.sql` for manual repair.

Definition of done: a tenant or a staff member of organization A cannot invoke
an RPC or read a file that belongs to organization B.

---

## Phase 2 — Data model and persistence completeness

- [x] Persist all organization settings fields exposed by the settings UI
      (organization city, payment merchant/bank details, EBM client/branch,
      invoice footer, auto-attach reference).
- [x] Persist expense category, vendor, and status; map `expense_categories`
      to the UI instead of hardcoding `"other"`.
- [x] Persist agreement deposit and penalty overrides.
- [x] Persist payment reference, bank name, proof path, and cash recipient.
- [x] Import expense and document records correctly and remove duplicate
      mapping helpers between `admin-users.ts` and `supabase-db.ts`
      (shared role mapping in `src/lib/users/role-mapping.ts`).
- [x] Normalize tenant status and monthly cycle. Status is persisted; the
      product intentionally supports a single monthly billing cycle.
- [x] Make invoice status mapping complete (`partially_paid`, `cancelled`,
      `overdue`).

Definition of done: what the UI shows and edits is what the database stores;
a page reload after an edit preserves every field.

---

## Phase 3 — Product completeness

- [x] Replace the disabled/simulated mobile-money payment flow with an
      explicit "record intent" flow that respects RLS. Tenants report a MoMo,
      Airtel, bank or cash payment; nothing counts as collected until staff
      verify it.
- [x] Replace hardcoded dashboard periods (`Jan - Nov 2026`,
      `November 2026 rent cycle`) with computed periods.
- [x] Invite/manage members per organization, including cross-org users.
      Removing a member ends access to the active organization only.
- [x] Add organization-level audit trail views at `/admin/activity`.
- [x] Add document upload/download UX wired to the private storage buckets at
      `/admin/documents` and under the tenant document library.
- [x] Add role-aware navigation for Property Manager/Viewer. Both use the admin
      portal with restricted navigation; viewers get read-only storage access.

Definition of done: every visible control performs a real, authorized action.

---

## Phase 4 — Reliability and UX

- [ ] Add error boundaries and a real error state to `useDatabase` (retry,
      message, empty state).
- [ ] Replace per-render `getServerSnapshot` object creation with a stable
      snapshot.
- [ ] Add loading/skeleton states consistently across portals.
- [ ] Add empty states for every workspace.
- [ ] Make the command search and notification badge organization-aware.
- [ ] Add optimistic/cached updates or realtime refresh so users do not need
      a hard reload after mutations.

Definition of done: no silent failures, no blank screens, no stale cross-org
data after switching.

---

## Phase 5 — Quality, testing, and operations

- [ ] Add unit tests for data mapping and organization resolution.
- [ ] Add integration tests for RLS (two orgs, staff/tenant users).
- [ ] Add a test script and CI (typecheck, lint, build, tests).
- [ ] Add a proper README and deployment guide (Vercel + Supabase).
- [ ] Add database backup/restore and migration verification steps.
- [ ] Add observability (error reporting, structured logs).

Definition of done: every phase change is protected by automated checks and a
fresh environment can be provisioned from the repository alone.
