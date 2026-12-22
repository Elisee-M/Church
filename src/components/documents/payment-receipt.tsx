"use client";

import type { ReactNode } from "react";
import { BadgeCheck, ReceiptText } from "lucide-react";
import type { Payment } from "@/types";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  monthLabel,
} from "@/lib/utils";
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  VERIFICATION_LABELS,
} from "@/lib/constants";
import { useDatabase } from "@/hooks/use-database";
import { Logo } from "@/components/layout/logo";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

function Detail({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-[0.06em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-sm font-medium text-foreground">{value || "—"}</p>
    </div>
  );
}

function BalanceRow({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-4 text-sm", strong && "font-semibold")}>
      <span className={strong ? "text-foreground" : "text-muted-foreground"}>{label}</span>
      <span className="text-right text-foreground">{value}</span>
    </div>
  );
}

export function PaymentReceiptDocument({
  payment,
  className,
}: {
  payment: Payment;
  className?: string;
}) {
  const db = useDatabase();
  const tenant = db.tenants.find((item) => item.id === payment.tenantId);
  const invoice = db.invoices.find((item) => item.id === payment.invoiceId);
  const org = db.settings.organization;
  const reversed = payment.amount < 0;
  const pending = payment.verification === "pending";
  const balance = invoice ? Math.max(invoice.amount - invoice.amountPaid, 0) : 0;
  const orgName = org.legalName || org.name || "Genzura";
  const orgContact = [org.address, org.city, org.phone, org.email].filter(Boolean).join(" · ");
  const tenantContact = [tenant?.phone, tenant?.email].filter(Boolean).join(" · ");

  return (
    <div className={cn("overflow-hidden rounded-card bg-white text-foreground", className)}>
      <div className="h-1 bg-primary" />

      <div className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            {org.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={org.logoUrl}
                alt={org.name || "Organization"}
                className="h-9 w-auto max-w-40 object-contain"
              />
            ) : (
              <Logo className="h-9" />
            )}
            <p className="mt-3 font-display text-lg font-semibold">{orgName}</p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
              {orgContact || "Property and rental office"}
            </p>
            {org.tin && <p className="mt-1 text-xs text-muted-foreground">TIN: {org.tin}</p>}
          </div>

          <div className="text-right">
            <span className="inline-flex items-center gap-2 rounded-pill bg-primary-soft px-3 py-1 text-xs font-medium text-accent-foreground">
              <ReceiptText className="size-4" />
              Payment receipt
            </span>
            <p className="mt-3 font-mono text-sm font-semibold">{payment.reference}</p>
            <p className="mt-1 text-xs text-muted-foreground">{formatDate(payment.date)}</p>
          </div>
        </div>

        <div className="mt-6 rounded-card bg-surface p-6">
          <p className="text-xs font-medium uppercase tracking-[0.06em] text-muted-foreground">
            {reversed ? "Amount reversed" : "Amount received"}
          </p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
            <p className="font-display text-[34px] font-semibold leading-none tracking-[-0.03em]">
              {formatCurrency(Math.abs(payment.amount))}
            </p>
            <Badge variant={payment.status === "completed" ? "success" : pending ? "warning" : "neutral"}>
              {PAYMENT_STATUS_LABELS[payment.status] ?? payment.status}
            </Badge>
          </div>
        </div>

        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.06em] text-muted-foreground">
              From
            </p>
            <p className="mt-1 text-sm font-semibold">{orgName}</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {[org.address, org.city].filter(Boolean).join(", ") || "Rwanda"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{org.phone || org.email}</p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.06em] text-muted-foreground">
              To
            </p>
            <p className="mt-1 text-sm font-semibold">{tenant?.name ?? "Tenant"}</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {tenant?.address || tenantContact || "Tenant account"}
            </p>
            {tenant?.tin && <p className="mt-1 text-xs text-muted-foreground">TIN: {tenant.tin}</p>}
          </div>
        </div>

        <div className="mt-6 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          <Detail label="Invoice" value={invoice?.number ?? "Not linked"} />
          <Detail
            label="Rent period"
            value={invoice ? monthLabel(invoice.period) : "—"}
          />
          <Detail label="Due date" value={invoice ? formatDate(invoice.dueDate) : "—"} />
          <Detail
            label="Payment method"
            value={PAYMENT_METHOD_LABELS[payment.method] ?? payment.method}
          />
          <Detail label="Payment date" value={formatDate(payment.date)} />
          <Detail
            label="Verification"
            value={VERIFICATION_LABELS[payment.verification] ?? payment.verification}
          />
          {payment.bankName && <Detail label="Bank" value={payment.bankName} />}
          {payment.phone && <Detail label="Mobile number" value={payment.phone} />}
          {payment.cashReceivedBy && (
            <Detail label="Cash received by" value={payment.cashReceivedBy} />
          )}
          <Detail
            label="Verified by"
            value={
              payment.verifiedBy
                ? `${payment.verifiedBy}${payment.verifiedAt ? ` · ${formatDateTime(payment.verifiedAt)}` : ""}`
                : "Pending verification"
            }
          />
        </div>

        <div className="mt-6 rounded-card bg-surface p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
            Invoice balance
          </p>
          {invoice ? (
            <>
              <div className="mt-3 space-y-2">
                <BalanceRow label="Invoice total" value={formatCurrency(invoice.amount)} />
                <BalanceRow label="Paid to date" value={formatCurrency(invoice.amountPaid)} />
                <BalanceRow label="This payment" value={formatCurrency(payment.amount)} />
                <div className="border-t border-border pt-2">
                  <BalanceRow label="Balance" value={formatCurrency(balance)} strong />
                </div>
              </div>
              {pending && (
                <p className="mt-3 text-xs leading-5 text-warning-ink">
                  This payment is still under review. The balance will update after it is
                  approved.
                </p>
              )}
            </>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              The related invoice is no longer available. Payment amount:{" "}
              <span className="font-medium text-foreground">{formatCurrency(payment.amount)}</span>
              .
            </p>
          )}
        </div>

        {payment.notes && (
          <p className="mt-4 rounded-card bg-surface px-4 py-3 text-xs leading-5 text-muted-foreground">
            {payment.notes}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-border pt-4">
          <p className="max-w-md text-xs leading-5 text-muted-foreground">
            Generated with Genzura · Provided by {orgName}. This receipt confirms a payment
            received by {orgName} and is not an EBM fiscal invoice. Keep it for your records.
          </p>
          {payment.verification === "verified" && (
            <span className="flex items-center gap-1 text-xs font-medium text-success-ink">
              <BadgeCheck className="size-4" /> Verified
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
