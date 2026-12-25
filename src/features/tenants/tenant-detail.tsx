"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Download,
  FileText,
  Mail,
  MapPin,
  Phone,
  Pencil,
  Plus,
  ReceiptText,
  ScrollText,
  UserRound,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import {
  AGREEMENT_STATUS_LABELS,
  INVOICE_STATUS_LABELS,
  PAYMENT_METHOD_SHORT,
  SPACE_CATEGORY_LABELS,
  TENANT_TYPE_LABELS,
} from "@/lib/constants";
import { formatCurrency, formatDate, formatPercent, initials } from "@/lib/utils";
import { getTenantStatement, getTenantSummary, invoiceBalance } from "@/lib/mock-data/analytics";
import { setTenantStatus } from "@/lib/services";
import { useDatabase } from "@/hooks/use-database";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/states";
import { ListSearchInput } from "@/components/shared/list-search-input";
import { TenantFormDialog } from "./tenant-form-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";

export function TenantDetail({ tenantId }: { tenantId: string }) {
  const db = useDatabase();
  const [editing, setEditing] = React.useState(false);
  const [confirmStatus, setConfirmStatus] = React.useState(false);
  const [spaceQuery, setSpaceQuery] = React.useState("");
  const [agreementQuery, setAgreementQuery] = React.useState("");
  const [invoiceQuery, setInvoiceQuery] = React.useState("");
  const [paymentQuery, setPaymentQuery] = React.useState("");
  const [documentQuery, setDocumentQuery] = React.useState("");
  const tenant = db.tenants.find((item) => item.id === tenantId);
  const summary = getTenantSummary(db, tenantId);
  const statement = getTenantStatement(db, tenantId);
  const agreements = db.agreements
    .filter((agreement) => agreement.tenantId === tenantId)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  const invoices = db.invoices
    .filter((invoice) => invoice.tenantId === tenantId)
    .sort((a, b) => b.issueDate.localeCompare(a.issueDate));
  const payments = db.payments
    .filter((payment) => payment.tenantId === tenantId)
    .sort((a, b) => b.date.localeCompare(a.date));
  const documents = db.documents.filter((document) => document.tenantId === tenantId);
  const activeSpaces = summary.spaces;

  const spaceQueryNormalized = spaceQuery.trim().toLowerCase();
  const visibleSpaces = spaceQueryNormalized
    ? activeSpaces.filter((space) => {
        const haystack = [space.name, space.code, SPACE_CATEGORY_LABELS[space.category], space.status]
          .join(" ")
          .toLowerCase();
        return haystack.includes(spaceQueryNormalized);
      })
    : activeSpaces;
  const agreementQueryNormalized = agreementQuery.trim().toLowerCase();
  const visibleAgreements = agreementQueryNormalized
    ? agreements.filter((agreement) => {
        const haystack = [agreement.reference, agreement.status].join(" ").toLowerCase();
        return haystack.includes(agreementQueryNormalized);
      })
    : agreements;
  const invoiceQueryNormalized = invoiceQuery.trim().toLowerCase();
  const visibleInvoices = invoiceQueryNormalized
    ? invoices.filter((invoice) => {
        const haystack = [invoice.number, invoice.period, invoice.status].join(" ").toLowerCase();
        return haystack.includes(invoiceQueryNormalized);
      })
    : invoices;
  const paymentQueryNormalized = paymentQuery.trim().toLowerCase();
  const visiblePayments = paymentQueryNormalized
    ? payments.filter((payment) => {
        const haystack = [PAYMENT_METHOD_SHORT[payment.method], payment.reference, payment.date]
          .join(" ")
          .toLowerCase();
        return haystack.includes(paymentQueryNormalized);
      })
    : payments;
  const documentQueryNormalized = documentQuery.trim().toLowerCase();
  const visibleDocuments = documentQueryNormalized
    ? documents.filter((document) => {
        const haystack = [document.name, document.type].join(" ").toLowerCase();
        return haystack.includes(documentQueryNormalized);
      })
    : documents;

  // Without a search the previews keep their original limits; with a search
  // every matching record is shown.
  const invoiceDisplayList = invoiceQueryNormalized
    ? visibleInvoices
    : visibleInvoices.slice(0, 6);
  const paymentDisplayList = paymentQueryNormalized
    ? visiblePayments
    : visiblePayments.slice(0, 4);
  const documentDisplayList = documentQueryNormalized
    ? visibleDocuments
    : visibleDocuments.slice(0, 4);

  if (!tenant) {
    return (
      <div>
        <PageHeader title="Tenant not found" backHref="/admin/tenants" />
        <div className="rounded-card bg-surface">
          <EmptyState
            icon={UserRound}
            title="This tenant record does not exist"
            description="It may have been removed or the link is incorrect."
            action={
              <Button asChild variant="outline" size="sm">
                <Link href="/admin/tenants">Back to tenants</Link>
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        backHref="/admin/tenants"
        breadcrumbs={[
          { label: "Tenants", href: "/admin/tenants" },
          { label: tenant.name },
        ]}
        title={tenant.name}
        badge={
          <div className="flex items-center gap-1.5">
            <StatusBadge status={tenant.status} />
            <Badge variant="neutral">{TENANT_TYPE_LABELS[tenant.type]}</Badge>
          </div>
        }
        description={`Tenant since ${formatDate(tenant.since)} Â· ${tenant.address}`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setConfirmStatus(true)}>
              {tenant.status === "active" ? <UserRound className="size-3.5" /> : <UserRound className="size-3.5" />}
              {tenant.status === "active" ? "Deactivate" : "Reactivate"}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil className="size-3.5" /> Edit
            </Button>
            <Button size="sm" asChild>
              <Link href={`/admin/agreements?tenant=${tenant.id}`}>
                <Plus className="size-3.5" /> New agreement
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard emphasis label="Monthly rent" value={formatCurrency(summary.monthlyRent)} hint={`${activeSpaces.length} rented spaces`} icon={Building2} tone="navy" />
        <StatCard label="Outstanding" value={formatCurrency(summary.balance)} hint={`${summary.pendingInvoices.length} open invoices`} icon={ReceiptText} tone={summary.balance > 0 ? "warning" : "success"} />
        <StatCard label="Total paid" value={formatCurrency(statement.paid, true)} hint="Verified and completed" icon={Wallet} tone="success" />
        <StatCard label="Agreements" value={agreements.length} hint={`${agreements.filter((agreement) => agreement.status === "active" || agreement.status === "expiring").length} active`} icon={ScrollText} tone="default" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-4">
          <SectionCard
            title="Contact details"
            action={<Avatar className="size-10"><AvatarFallback>{initials(tenant.name)}</AvatarFallback></Avatar>}
          >
            <div className="space-y-3.5 px-5 pb-5">
              <div className="flex items-start gap-2.5">
                <Mail className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Email</p>
                  <p className="truncate text-sm">{tenant.email}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Phone className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Phone</p>
                  <p className="text-sm">{tenant.phone}</p>
                  {tenant.altPhone && <p className="text-xs text-muted-foreground">{tenant.altPhone}</p>}
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Address</p>
                  <p className="text-sm">{tenant.address}</p>
                </div>
              </div>
              {(tenant.buildingId || tenant.rooms?.length) && (
                <div className="flex items-start gap-2.5">
                  <Building2 className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Location</p>
                    <p className="text-sm">
                      {db.buildings.find((b) => b.id === tenant.buildingId)?.name ?? "Building"}
                    </p>
                    <div className="mt-1 space-y-1 text-xs text-muted-foreground">
                      {(tenant.rooms?.length
                        ? tenant.rooms
                        : Array.from({ length: tenant.roomsNeeded ?? 1 }, (_, index) => ({
                            floorId: tenant.floorId,
                            roomNumber: (tenant.roomNumbers?.length ? tenant.roomNumbers : tenant.roomNumber ? [tenant.roomNumber] : [])[index],
                            monthlyRent: undefined as number | undefined,
                          }))).map((room, index) => (
                        <p key={index}>
                          {db.floors.find((floor) => floor.id === room.floorId)?.name ?? "Floor"} · Room {room.roomNumber || index + 1}
                          {typeof room.monthlyRent === "number" && room.monthlyRent > 0
                            ? ` · ${formatCurrency(room.monthlyRent, true)}`
                            : ""}
                        </p>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              <div className="flex items-start gap-2.5">
                <CalendarDays className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Tenant since</p>
                  <p className="text-sm">{formatDate(tenant.since, "long")}</p>
                </div>
              </div>
              <Separator />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">National ID</p>
                  <p className="mt-0.5 font-mono text-xs">{tenant.nationalId ?? "â€”"}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">TIN</p>
                  <p className="mt-0.5 font-mono text-xs">{tenant.tin ?? "â€”"}</p>
                </div>
              </div>
              {tenant.contactName && (
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Contact person</p>
                  <p className="mt-0.5 text-sm">{tenant.contactName}</p>
                </div>
              )}
              {tenant.notes && (
                <div className="rounded-xl bg-background p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Notes</p>
                  <p className="mt-1 text-xs leading-relaxed">{tenant.notes}</p>
                </div>
              )}
            </div>
          </SectionCard>

          <SectionCard
            title="Rented spaces"
            description={`${activeSpaces.length} spaces on record`}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <ListSearchInput
                  value={spaceQuery}
                  onChange={setSpaceQuery}
                  placeholder="Search spaces…"
                />
                <Button variant="ghost" size="icon-sm" asChild>
                  <Link href="/admin/properties">
                    <ArrowRight className="size-4" />
                    <span className="sr-only">Open properties</span>
                  </Link>
                </Button>
              </div>
            }
          >
            <div className="divide-y divide-border/70">
              {visibleSpaces.map((space) => (
                <div key={space.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{space.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {space.code} Â· {SPACE_CATEGORY_LABELS[space.category]} Â· {space.sizeSqm} mÂ²
                    </p>
                  </div>
                  <p className="shrink-0 text-xs font-semibold">{formatCurrency(space.monthlyRent, true)}</p>
                </div>
              ))}
              {visibleSpaces.length === 0 && (
                <p className="px-5 py-8 text-center text-xs text-muted-foreground">
                  {spaceQueryNormalized
                    ? "No spaces match this search."
                    : "No spaces assigned."}
                </p>
              )}
            </div>
          </SectionCard>
        </div>

        <div className="space-y-4 xl:col-span-8">
          <SectionCard title="Account statement" description="Billed rent versus payments received">
            <div className="px-5 pb-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-background p-3">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Total billed</p>
                  <p className="mt-1 font-display text-[18px] font-semibold">{formatCurrency(statement.billed)}</p>
                </div>
                <div className="rounded-xl bg-background p-3">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Paid</p>
                  <p className="mt-1 font-display text-[18px] font-semibold text-success">{formatCurrency(statement.paid)}</p>
                </div>
                <div className="rounded-xl bg-background p-3">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Balance</p>
                  <p className={`mt-1 font-display text-[18px] font-semibold ${statement.balance > 0 ? "text-warning" : "text-success"}`}>
                    {formatCurrency(statement.balance)}
                  </p>
                </div>
              </div>
              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Collection rate</span>
                  <span className="font-medium">
                    {formatPercent(statement.billed ? (statement.paid / statement.billed) * 100 : 0)}
                  </span>
                </div>
                <Progress value={statement.billed ? (statement.paid / statement.billed) * 100 : 0} className="h-2" />
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title="Agreements"
            description="Rental terms, spaces and renewal status"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <ListSearchInput
                  value={agreementQuery}
                  onChange={setAgreementQuery}
                  placeholder="Search agreements…"
                />
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/admin/agreements">
                    All agreements <ArrowRight className="size-3.5" />
                  </Link>
                </Button>
              </div>
            }
          >
            <div className="divide-y divide-border/70">
              {visibleAgreements.map((agreement) => (
                <div key={agreement.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <ScrollText className="size-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{agreement.reference}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(agreement.startDate)} â†’ {formatDate(agreement.endDate)} Â·
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold">
                      {formatCurrency(agreement.lineItems.reduce((sum, line) => sum + line.monthlyRent, 0))}
                    </p>
                    <StatusBadge
                      status={agreement.status}
                      label={AGREEMENT_STATUS_LABELS[agreement.status]}
                      className="mt-0.5 h-4 px-1.5 text-xs"
                    />
                  </div>
                </div>
              ))}
              {visibleAgreements.length === 0 && (
                <p className="px-5 py-8 text-center text-xs text-muted-foreground">
                  {agreementQueryNormalized
                    ? "No agreements match this search."
                    : "No agreements yet."}
                </p>
              )}
            </div>
          </SectionCard>

          <SectionCard
            title="Invoice history"
            description="All invoices issued to this tenant"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <ListSearchInput
                  value={invoiceQuery}
                  onChange={setInvoiceQuery}
                  placeholder="Search invoices…"
                />
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/admin/invoices">
                    All invoices <ArrowRight className="size-3.5" />
                  </Link>
                </Button>
              </div>
            }
          >
            <div className="divide-y divide-border/70">
              {invoiceDisplayList.map((invoice) => (
                <Link
                  key={invoice.id}
                  href={`/admin/invoices/${invoice.id}`}
                  className="flex items-center gap-3 px-5 py-3 transition hover:bg-muted/40"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{invoice.number}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(invoice.issueDate, "month")} Â· due {formatDate(invoice.dueDate)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold">{formatCurrency(invoiceBalance(invoice))}</p>
                    <StatusBadge
                      status={invoice.status}
                      label={INVOICE_STATUS_LABELS[invoice.status]}
                      className="mt-0.5 h-4 px-1.5 text-xs"
                    />
                  </div>
                </Link>
              ))}
              {invoiceDisplayList.length === 0 && (
                <p className="px-5 py-8 text-center text-xs text-muted-foreground">
                  {invoiceQueryNormalized
                    ? "No invoices match this search."
                    : "No invoices yet."}
                </p>
              )}
            </div>
          </SectionCard>

          <div className="grid gap-4 md:grid-cols-2">
            <SectionCard
              title="Recent payments"
              description="Latest rent payments"
              action={
                <ListSearchInput
                  value={paymentQuery}
                  onChange={setPaymentQuery}
                  placeholder="Search payments…"
                />
              }
            >
              <div className="divide-y divide-border/70">
                {paymentDisplayList.map((payment) => (
                  <div key={payment.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium">{PAYMENT_METHOD_SHORT[payment.method]}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {formatDate(payment.date)} Â· {payment.reference}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-semibold">{formatCurrency(payment.amount)}</p>
                      <StatusBadge status={payment.status} className="mt-0.5 h-4 px-1.5 text-xs" />
                    </div>
                  </div>
                ))}
                {paymentDisplayList.length === 0 && (
                  <p className="px-5 py-8 text-center text-xs text-muted-foreground">
                    {paymentQueryNormalized
                      ? "No payments match this search."
                      : "No payments yet."}
                  </p>
                )}
              </div>
            </SectionCard>

            <SectionCard
              title="Documents"
              description={`${documents.length} files on record`}
              action={
                <ListSearchInput
                  value={documentQuery}
                  onChange={setDocumentQuery}
                  placeholder="Search documents…"
                />
              }
            >
              <div className="divide-y divide-border/70">
                {documentDisplayList.map((document) => (
                  <div key={document.id} className="flex items-center gap-3 px-5 py-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <FileText className="size-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{document.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(document.date)} Â· {document.fileSize}
                      </p>
                    </div>
                    <Button variant="ghost" size="icon-xs" aria-label="Download document">
                      <Download className="size-3.5" />
                    </Button>
                  </div>
                ))}
                {documentDisplayList.length === 0 && (
                  <p className="px-5 py-8 text-center text-xs text-muted-foreground">
                    {documentQueryNormalized
                      ? "No documents match this search."
                      : "No documents yet."}
                  </p>
                )}
              </div>
            </SectionCard>
          </div>
        </div>
      </div>

      {editing && <TenantFormDialog tenant={tenant} onClose={() => setEditing(false)} />}

      <ConfirmDialog
        open={confirmStatus}
        onOpenChange={setConfirmStatus}
        title={tenant.status === "active" ? "Deactivate tenant?" : "Reactivate tenant?"}
        description={
          tenant.status === "active"
            ? `${tenant.name} will be marked inactive. Agreements, invoices and payments remain in the historical record.`
            : `${tenant.name} will regain access to the tenant portal.`
        }
        confirmLabel={tenant.status === "active" ? "Deactivate" : "Reactivate"}
        variant={tenant.status === "active" ? "destructive" : "default"}
        onConfirm={async () => {
          const next = tenant.status === "active" ? "inactive" : "active";
          try {
            await setTenantStatus(tenant.id, next);
            toast.success(next === "active" ? "Tenant reactivated" : "Tenant deactivated");
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not update tenant status.");
          }
          setConfirmStatus(false);
        }}
      />
    </div>
  );
}
