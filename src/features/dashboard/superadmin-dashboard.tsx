import Link from "next/link";
import {
  AlertTriangle,
  Clock3,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  formatCurrency,
  formatDate,
  formatPercent,
  monthLabel,
} from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { OpenOrganizationButton } from "./open-organization-button";

type OrganizationRow = {
  id: string;
  name: string | null;
  city: string | null;
  church_name: string | null;
};

type OrganizationIdRow = { organization_id: string };
type SpaceRow = { organization_id: string; occupancy_status: string | null };
type TenantRow = { organization_id: string; status: string | null };
type InvoiceRow = {
  organization_id: string;
  total_amount: number | string | null;
  amount_paid: number | string | null;
  balance_due: number | string | null;
  due_date: string | null;
  status: string | null;
};
type PaymentRow = { organization_id: string; amount: number | string | null };

type OrganizationSummary = {
  id: string;
  name: string;
  location: string;
  buildings: number;
  spaces: number;
  occupiedSpaces: number;
  tenants: number;
  outstanding: number;
  overdueCount: number;
  overdueAmount: number;
  collected: number;
  pendingCount: number;
  pendingAmount: number;
};

function invoiceBalance(invoice: InvoiceRow) {
  if (invoice.balance_due !== null && invoice.balance_due !== undefined) {
    return Math.max(Number(invoice.balance_due), 0);
  }
  return Math.max(
    Number(invoice.total_amount ?? 0) - Number(invoice.amount_paid ?? 0),
    0,
  );
}

export async function SuperadminDashboard({
  activeOrganizationId,
}: {
  activeOrganizationId?: string;
}) {
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 7)}-01`;

  const [
    organizationsResult,
    buildingsResult,
    spacesResult,
    tenantsResult,
    invoicesResult,
    collectedResult,
    pendingResult,
  ] = await Promise.all([
    supabase.from("organizations").select("id, name, city, church_name").order("name"),
    supabase.from("buildings").select("organization_id"),
    supabase.from("spaces").select("organization_id, occupancy_status"),
    supabase.from("tenants").select("organization_id, status"),
    supabase
      .from("invoices")
      .select(
        "organization_id, total_amount, amount_paid, balance_due, due_date, status",
      ),
    supabase
      .from("payments")
      .select("organization_id, amount")
      .eq("payment_status", "successful")
      .gte("payment_date", monthStart),
    supabase
      .from("payments")
      .select("organization_id, amount")
      .in("payment_status", ["pending", "under_review"]),
  ]);

  const firstError = [
    organizationsResult.error,
    buildingsResult.error,
    spacesResult.error,
    tenantsResult.error,
    invoicesResult.error,
    collectedResult.error,
    pendingResult.error,
  ].find(Boolean);

  if (firstError) {
    console.error("[superadmin] Failed to load platform overview:", firstError.message);
    return (
      <>
        <PageHeader
          title="All organizations"
          description="A system-wide view of every organization, property and rent balance."
          badge={<Badge variant="navy">Superadmin</Badge>}
        />
        <div className="rounded-card bg-surface p-6">
          <p className="font-display text-lg font-semibold">We could not load the overview</p>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
            The platform data did not arrive. Nothing was changed. Try again, and if it keeps
            failing check the database connection.
          </p>
          <Button asChild variant="outline" size="sm" className="mt-6">
            <Link href="/admin/dashboard">Try again</Link>
          </Button>
        </div>
      </>
    );
  }

  const organizations = (organizationsResult.data ?? []) as OrganizationRow[];
  const summaries = new Map<string, OrganizationSummary>();
  for (const organization of organizations) {
    summaries.set(organization.id, {
      id: organization.id,
      name: organization.name ?? "Untitled organization",
      location:
        [organization.city, organization.church_name].filter(Boolean).join(" · ") ||
        "No location recorded",
      buildings: 0,
      spaces: 0,
      occupiedSpaces: 0,
      tenants: 0,
      outstanding: 0,
      overdueCount: 0,
      overdueAmount: 0,
      collected: 0,
      pendingCount: 0,
      pendingAmount: 0,
    });
  }

  for (const row of (buildingsResult.data ?? []) as OrganizationIdRow[]) {
    const summary = summaries.get(row.organization_id);
    if (summary) summary.buildings += 1;
  }

  for (const row of (spacesResult.data ?? []) as SpaceRow[]) {
    const summary = summaries.get(row.organization_id);
    if (!summary) continue;
    summary.spaces += 1;
    if (row.occupancy_status === "occupied") summary.occupiedSpaces += 1;
  }

  for (const row of (tenantsResult.data ?? []) as TenantRow[]) {
    const summary = summaries.get(row.organization_id);
    if (summary && row.status !== "inactive") summary.tenants += 1;
  }

  for (const invoice of (invoicesResult.data ?? []) as InvoiceRow[]) {
    const summary = summaries.get(invoice.organization_id);
    if (!summary || invoice.status === "draft" || invoice.status === "cancelled") continue;
    const balance = invoiceBalance(invoice);
    if (balance <= 0) continue;
    summary.outstanding += balance;
    if (invoice.due_date && invoice.due_date < today) {
      summary.overdueCount += 1;
      summary.overdueAmount += balance;
    }
  }

  for (const payment of (collectedResult.data ?? []) as PaymentRow[]) {
    const summary = summaries.get(payment.organization_id);
    if (summary) summary.collected += Number(payment.amount ?? 0);
  }

  for (const payment of (pendingResult.data ?? []) as PaymentRow[]) {
    const summary = summaries.get(payment.organization_id);
    if (!summary) continue;
    summary.pendingCount += 1;
    summary.pendingAmount += Number(payment.amount ?? 0);
  }

  const organizationList = Array.from(summaries.values()).sort(
    (a, b) =>
      b.overdueAmount - a.overdueAmount ||
      b.outstanding - a.outstanding ||
      a.name.localeCompare(b.name),
  );

  const totals = organizationList.reduce(
    (sum, organization) => ({
      buildings: sum.buildings + organization.buildings,
      spaces: sum.spaces + organization.spaces,
      occupiedSpaces: sum.occupiedSpaces + organization.occupiedSpaces,
      tenants: sum.tenants + organization.tenants,
      outstanding: sum.outstanding + organization.outstanding,
      overdueCount: sum.overdueCount + organization.overdueCount,
      overdueAmount: sum.overdueAmount + organization.overdueAmount,
      collected: sum.collected + organization.collected,
      pendingCount: sum.pendingCount + organization.pendingCount,
      pendingAmount: sum.pendingAmount + organization.pendingAmount,
    }),
    {
      buildings: 0,
      spaces: 0,
      occupiedSpaces: 0,
      tenants: 0,
      outstanding: 0,
      overdueCount: 0,
      overdueAmount: 0,
      collected: 0,
      pendingCount: 0,
      pendingAmount: 0,
    },
  );

  const organizationsWithOverdue = organizationList.filter(
    (organization) => organization.overdueCount > 0,
  ).length;

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="All organizations"
        description="A system-wide view of every organization, property and rent balance. Open an organization to manage it."
        badge={<Badge variant="navy">Superadmin</Badge>}
        actions={
          <Button asChild>
            <Link href="/onboarding">
              <Plus className="size-4" /> Create organization
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          emphasis
          label="Organizations"
          value={organizationList.length}
          hint="Across the platform"
        />
        <StatCard
          label="Properties"
          value={totals.buildings}
          hint={`${totals.occupiedSpaces} of ${totals.spaces} spaces occupied`}
        />
        <StatCard
          label="Outstanding rent"
          value={formatCurrency(totals.outstanding, true)}
          hint={`${totals.overdueCount} invoice${totals.overdueCount === 1 ? "" : "s"} past due`}
        />
        <StatCard
          label="Collected this month"
          value={formatCurrency(totals.collected, true)}
          hint={monthLabel(today.slice(0, 7))}
        />
      </div>

      {(totals.overdueAmount > 0 || totals.pendingCount > 0) && (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {totals.overdueAmount > 0 && (
            <div className="flex flex-col gap-4 rounded-card bg-danger-soft p-4 sm:flex-row sm:items-center sm:gap-6">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-pill bg-destructive/10 text-destructive">
                <AlertTriangle className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-danger-ink">
                  {totals.overdueCount} invoice{totals.overdueCount === 1 ? "" : "s"} past due
                </p>
                <p className="mt-1 text-sm text-danger-ink">
                  <span className="font-semibold">{formatCurrency(totals.overdueAmount)}</span> is
                  unpaid across {organizationsWithOverdue} organization
                  {organizationsWithOverdue === 1 ? "" : "s"}.
                </p>
              </div>
              <Button
                asChild
                variant="outline"
                size="sm"
                className="shrink-0 border-danger-ink/20 bg-background text-danger-ink hover:bg-danger-soft"
              >
                <a href="#organizations">See organizations</a>
              </Button>
            </div>
          )}

          {totals.pendingCount > 0 && (
            <div className="flex flex-col gap-4 rounded-card bg-warning-soft p-4 sm:flex-row sm:items-center sm:gap-6">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-pill bg-warning/10 text-warning">
                <Clock3 className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-warning-ink">
                  {totals.pendingCount} payment{totals.pendingCount === 1 ? "" : "s"} waiting for
                  verification
                </p>
                <p className="mt-1 text-sm text-warning-ink">
                  {formatCurrency(totals.pendingAmount)} is not counted as collected yet.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      <section id="organizations" className="mt-8 scroll-mt-24">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-[-0.02em]">
              Organizations
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Each organization keeps its own properties, people and money.
            </p>
          </div>
          <Badge variant="neutral">
            {organizationList.length} organization{organizationList.length === 1 ? "" : "s"}
          </Badge>
        </div>

        {organizationList.length === 0 ? (
          <div className="rounded-card bg-surface">
            <EmptyState
              title="No organizations yet"
              description="Create the first organization to start managing properties and tenants."
              action={
                <Button asChild>
                  <Link href="/onboarding">
                    <Plus className="size-4" /> Create organization
                  </Link>
                </Button>
              }
            />
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {organizationList.map((organization) => {
              const occupancy = organization.spaces
                ? (organization.occupiedSpaces / organization.spaces) * 100
                : 0;
              return (
                <article
                  key={organization.id}
                  className="flex flex-col rounded-card bg-surface p-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-lg font-semibold tracking-[-0.02em]">
                        {organization.name}
                      </h3>
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {organization.location}
                      </p>
                    </div>
                    {organization.id === activeOrganizationId && (
                      <Badge variant="secondary">Current</Badge>
                    )}
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-muted-foreground">Buildings</p>
                      <p className="mt-1 text-sm font-semibold">{organization.buildings}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Tenants</p>
                      <p className="mt-1 text-sm font-semibold">{organization.tenants}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Outstanding</p>
                      <p className="mt-1 text-sm font-semibold">
                        {formatCurrency(organization.outstanding, true)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Past due</p>
                      <p className="mt-1 text-sm font-semibold">
                        {formatCurrency(organization.overdueAmount, true)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5">
                    <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                      <span>Occupancy</span>
                      <span>{formatPercent(occupancy)}</span>
                    </div>
                    <Progress value={occupancy} className="h-1.5" />
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {organization.overdueCount > 0 ? (
                      <Badge variant="danger">
                        {organization.overdueCount} past due
                      </Badge>
                    ) : null}
                    {organization.pendingCount > 0 ? (
                      <Badge variant="warning">
                        {organization.pendingCount} to verify
                      </Badge>
                    ) : null}
                    {organization.overdueCount === 0 && organization.pendingCount === 0 && (
                      <Badge variant="success">Up to date</Badge>
                    )}
                  </div>

                  <div className="mt-6 flex gap-2">
                    <OpenOrganizationButton
                      organizationId={organization.id}
                      href="/admin/properties"
                      variant="outline"
                      size="sm"
                      className="flex-1"
                    >
                      Open workspace
                    </OpenOrganizationButton>
                    <OpenOrganizationButton
                      organizationId={organization.id}
                      href="/admin/settings"
                      variant="ghost"
                      size="sm"
                    >
                      Settings
                    </OpenOrganizationButton>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-2">
          <ShieldCheck className="size-4" />
          Platform totals are read directly from every organization you are allowed to manage.
        </span>
        <span>Updated {formatDate(today)}</span>
      </div>
    </div>
  );
}
