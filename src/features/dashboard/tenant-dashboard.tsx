"use client";

import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FileText,
  FolderOpen,
  Home,
  Info,
  ReceiptText,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { PAYMENT_METHOD_SHORT, SPACE_CATEGORY_LABELS } from "@/lib/constants";
import { cn, formatCurrency, formatDate, formatPercent, daysBetween } from "@/lib/utils";
import {
  getOverdueSummary,
  getTenantSummary,
  invoiceBalance,
  todayISO,
} from "@/lib/mock-data/analytics";
import { useDatabase, usePageReady } from "@/hooks/use-database";
import { useCurrentTenantId } from "@/hooks/use-current-tenant";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { OverdueAlert } from "@/components/shared/overdue-alert";
import { LoadingPanel } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export function TenantDashboard() {
  const db = useDatabase();
  const ready = usePageReady();
  const tenantId = useCurrentTenantId();
  const summary = getTenantSummary(db, tenantId);
  const tenant = summary.tenant;
  const invoice = summary.currentInvoice;
  const daysToDue = invoice ? daysBetween(todayISO(), invoice.dueDate) : 0;
  const overdue = getOverdueSummary(summary.invoices);
  const documents = db.documents
    .filter((document) => document.tenantId === tenantId)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3);

  if (!ready) {
    return (
      <>
        <PageHeader title="My home" description="Loading your rental summary…" />
        <LoadingPanel />
      </>
    );
  }

  if (!tenant) {
    return (
      <PageHeader
        title="Tenant profile not found"
        description="No tenant account is available yet. Add a tenant in the admin portal to view this dashboard."
      />
    );
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        title={`Muraho, ${tenant.name.split(" ")[0]}`}
        description={`Your rental overview for ${formatDate(new Date(), "long")}. All amounts are in Rwandan Francs.`}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/tenant/invoices">
              <FileText className="size-4" /> My invoices
            </Link>
          </Button>
        }
      />

      {overdue.count > 0 ? (
        <OverdueAlert
          count={overdue.count}
          amount={overdue.amount}
          oldestDueDate={overdue.oldestDueDate}
          href="/tenant/invoices"
          actionLabel="See my invoices"
          title="Your rent is past due"
        />
      ) : invoice && daysToDue <= 10 ? (
        <div className="mb-6 flex flex-col gap-4 rounded-card bg-warning-soft p-4 sm:flex-row sm:items-center sm:gap-6">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-pill bg-warning/10 text-warning">
            <CalendarClock className="size-5" />
          </span>
          <div className="flex-1">
            <p className="text-sm font-semibold text-warning-ink">
              Rent is due in {Math.max(daysToDue, 0)} day{daysToDue === 1 ? "" : "s"}
            </p>
            <p className="mt-1 text-sm text-warning-ink">
              {formatCurrency(invoiceBalance(invoice))} remaining on invoice {invoice.number}.
            </p>
          </div>
          <Button size="sm" asChild className="shrink-0">
            <Link href={`/tenant/invoices/${invoice.id}`}>
              Pay now <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-card bg-primary-gradient p-6 text-white sm:col-span-2 xl:col-span-1">
          <p className="text-sm font-medium text-white/80">Current balance</p>
          <p className="mt-3 break-words font-display text-[24px] font-semibold leading-tight tracking-[-0.03em] sm:text-[32px] sm:leading-none">
            {formatCurrency(summary.balance)}
          </p>
          <p className="mt-2 text-xs text-white/80">
            {summary.nextDueDate ? `Due ${formatDate(summary.nextDueDate)}` : "Nothing due right now"}
          </p>
          {summary.balance > 0 && (
            <Button
              asChild
              size="sm"
              variant="secondary"
              className="mt-5 bg-white text-primary hover:bg-white/90"
            >
              <Link href={invoice ? `/tenant/pay?invoice=${invoice.id}` : "/tenant/pay"}>
                <CreditCard className="size-4" /> Pay now
              </Link>
            </Button>
          )}
        </div>

        <StatCard
          label="Monthly rent"
          value={formatCurrency(summary.monthlyRent)}
          hint={`${summary.spaces.length} space${summary.spaces.length === 1 ? "" : "s"} on your agreement`}
          icon={Home}
        />
        <StatCard
          label="Next due date"
          value={summary.nextDueDate ? formatDate(summary.nextDueDate) : "—"}
          hint={invoice ? `Invoice ${invoice.number}` : "No open invoice"}
          icon={CalendarClock}
        />
        <StatCard
          label="Agreement"
          value={summary.agreement ? "Active" : "—"}
          hint={
            summary.agreement
              ? `${summary.agreement.reference} · ends ${formatDate(summary.agreement.endDate)}`
              : "No active agreement"
          }
          icon={ShieldCheck}
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-12">
        <SectionCard
          className="xl:col-span-7"
          title="Current rent invoice"
          description={invoice ? `${invoice.number} · ${formatDate(invoice.issueDate, "long")}` : "Nothing outstanding"}
          action={invoice ? <StatusBadge status={invoice.status} /> : undefined}
        >
          {invoice ? (
            <div className="px-5 pb-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                    Balance due
                  </p>
                  <p className="mt-1 break-words font-display text-[24px] font-semibold leading-tight tracking-tight sm:text-[30px] sm:leading-none">
                    {formatCurrency(invoiceBalance(invoice))}
                  </p>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Due {formatDate(invoice.dueDate)} · {formatPercent((invoice.amountPaid / invoice.amount) * 100)} paid
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/tenant/invoices/${invoice.id}`}>Details</Link>
                  </Button>
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/tenant/pay?invoice=${invoice.id}`}>
                      <CreditCard className="size-4" /> Pay rent
                    </Link>
                  </Button>
                </div>
              </div>

              <div className="mt-5 space-y-2 rounded-xl bg-background p-4">
                {invoice.lineItems.map((line) => {
                  const space = db.spaces.find((item) => item.id === line.spaceId);
                  return (
                    <div key={line.id} className="flex items-start justify-between gap-4 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{line.description}</p>
                        <p className="text-xs text-muted-foreground">
                          {space?.code} · {SPACE_CATEGORY_LABELS[space?.category ?? "shop"]}
                        </p>
                      </div>
                      <span className="shrink-0 font-medium">{formatCurrency(line.amount)}</span>
                    </div>
                  );
                })}
                <div className="flex items-center justify-between border-t border-border pt-2 text-sm font-semibold">
                  <span>Total</span>
                  <span>{formatCurrency(invoice.amount)}</span>
                </div>
              </div>

              <div className="mt-3 flex items-start gap-2 rounded-xl bg-primary-soft/60 px-4 py-3 text-xs leading-5 text-muted-foreground">
                <Info className="mt-0.5 size-4 shrink-0" />
                Pay with MTN MoMo, Airtel Money or bank transfer. Genzura will never ask for your Mobile Money PIN.
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center px-5 py-12 text-center">
              <CheckCircle2 className="size-9 text-success" strokeWidth={1.5} />
              <p className="mt-3 text-sm font-semibold">You are all caught up</p>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                There are no outstanding invoices on your account. Your next invoice will appear here.
              </p>
            </div>
          )}
        </SectionCard>

        <SectionCard
          className="xl:col-span-5"
          title="My rental spaces"
          description={summary.agreement ? `Agreement ${summary.agreement.reference}` : "No active agreement"}
          action={
            <Button variant="ghost" size="sm" asChild>
              <Link href="/tenant/rentals">
                Details <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
          }
        >
          <div className="divide-y divide-border/70">
            {summary.spaces.map((space) => {
              const building = db.buildings.find((item) => item.id === space.buildingId);
              const floor = db.floors.find((item) => item.id === space.floorId);
              return (
                <div key={space.id} className="flex items-start gap-3 px-5 py-3.5">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <Building2 className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{space.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {space.code} · {building?.name} · {floor?.name}
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <Badge variant="neutral" className="h-4 px-1.5 text-xs">
                        {SPACE_CATEGORY_LABELS[space.category]}
                      </Badge>
                      <span className="text-xs text-muted-foreground">{space.sizeSqm} m²</span>
                    </div>
                  </div>
                  <p className="shrink-0 text-xs font-semibold">{formatCurrency(space.monthlyRent)}</p>
                </div>
              );
            })}
            {summary.spaces.length === 0 && (
              <p className="px-5 py-10 text-center text-xs text-muted-foreground">
                No spaces linked to your account.
              </p>
            )}
          </div>
        </SectionCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-12">
        <SectionCard
          className="xl:col-span-7"
          title="Recent payments"
          description="Confirmed and pending payments on your account."
          action={
            <Button variant="ghost" size="sm" asChild>
              <Link href="/tenant/payments">
                View all <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          }
        >
          <div className="divide-y divide-border/70">
            {summary.recentPayments.map((payment) => {
              const related = db.invoices.find((item) => item.id === payment.invoiceId);
              return (
                <div key={payment.id} className="flex items-center gap-3 px-5 py-3">
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-lg",
                      payment.status === "completed"
                        ? "bg-success/10 text-success"
                        : payment.status === "pending"
                          ? "bg-warning/10 text-warning"
                          : "bg-destructive/10 text-destructive",
                    )}
                  >
                    {payment.status === "completed" ? (
                      <CheckCircle2 className="size-3.5" />
                    ) : (
                      <Wallet className="size-3.5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{PAYMENT_METHOD_SHORT[payment.method]}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {related?.number} · {formatDate(payment.date)} · {payment.reference}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold">{formatCurrency(payment.amount)}</p>
                    <StatusBadge status={payment.status} className="mt-0.5 h-4 px-1.5 text-xs" />
                  </div>
                </div>
              );
            })}
            {summary.recentPayments.length === 0 && (
              <p className="px-5 py-10 text-center text-xs text-muted-foreground">No payments yet.</p>
            )}
          </div>
        </SectionCard>

        <div className="space-y-4 xl:col-span-5">
          <SectionCard
            title="Documents"
            description="Invoices, receipts and your agreement"
            action={
              <Button variant="ghost" size="sm" asChild>
                <Link href="/tenant/documents">
                  All <ArrowUpRight className="size-3.5" />
                </Link>
              </Button>
            }
          >
            <div className="divide-y divide-border/70">
              {documents.map((document) => (
                <Link
                  key={document.id}
                  href="/tenant/documents"
                  className="flex items-center gap-3 px-5 py-3 transition hover:bg-muted/40"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <FileText className="size-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium">{document.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(document.date)} · {document.fileSize}
                    </p>
                  </div>
                  <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground/50" />
                </Link>
              ))}
              {documents.length === 0 && (
                <p className="px-5 py-8 text-center text-xs text-muted-foreground">No documents yet.</p>
              )}
            </div>
          </SectionCard>

          <div className="grid grid-cols-2 gap-3">
            <Link
              href="/tenant/pay"
              className="group rounded-card bg-surface p-5 transition hover:bg-primary-soft/60"
            >
              <span className="flex size-10 items-center justify-center rounded-pill bg-primary-soft text-primary">
                <CreditCard className="size-4" />
              </span>
              <p className="mt-3 text-sm font-semibold">Pay rent</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">MoMo or bank transfer</p>
            </Link>
            <Link
              href="/tenant/documents"
              className="group rounded-card bg-surface p-5 transition hover:bg-primary-soft/60"
            >
              <span className="flex size-10 items-center justify-center rounded-pill bg-primary-soft text-primary">
                <FolderOpen className="size-4" />
              </span>
              <p className="mt-3 text-sm font-semibold">Documents</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">Receipts & agreement</p>
            </Link>
          </div>

          <div className="rounded-card bg-surface px-5 py-4">
            <div className="flex items-center gap-2 text-sm font-medium">
              <ReceiptText className="size-4 text-muted-foreground" />
              Need a receipt?
            </div>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              A payment receipt is available for every confirmed payment. EBM fiscal invoices are issued separately by the accountant.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
