"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BadgeCheck,
  Banknote,
  Check,
  Clock3,
  Download,
  FileCheck2,
  Landmark,
  Search,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { toast } from "sonner";
import type { Payment } from "@/types";
import { PAYMENT_METHOD_SHORT, VERIFICATION_LABELS } from "@/lib/constants";
import { formatCurrency, formatDate, formatDateTime, initials } from "@/lib/utils";
import { currentMonthKey } from "@/lib/mock-data/analytics";
import { verifyPayment } from "@/lib/services";
import { useDatabase, usePageReady } from "@/hooks/use-database";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { SectionCard } from "@/components/shared/section-card";
import { EmptyState, LoadingPanel } from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
import { ConfirmDialog, ReasonDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function VerificationQueue() {
  const db = useDatabase();
  const ready = usePageReady();
  const [methodFilter, setMethodFilter] = React.useState("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [approveTarget, setApproveTarget] = React.useState<Payment | null>(null);
  const [rejectTarget, setRejectTarget] = React.useState<Payment | null>(null);

  const pending = db.payments
    .filter((payment) => payment.verification === "pending")
    .sort((a, b) => a.date.localeCompare(b.date));
  const needle = searchQuery.trim().toLowerCase();
  const paymentMatchesSearch = (payment: Payment): boolean => {
    if (!needle) return true;
    const tenant = db.tenants.find((item) => item.id === payment.tenantId);
    const invoice = db.invoices.find((item) => item.id === payment.invoiceId);
    return [
      tenant?.name ?? "",
      payment.reference,
      invoice?.number ?? "",
      payment.method,
      payment.date,
      payment.phone ?? "",
      payment.bankName ?? "",
      payment.proofName ?? "",
    ]
      .join(" ")
      .toLowerCase()
      .includes(needle);
  };
  const filtered = pending
    .filter(
      (payment) =>
        methodFilter === "all" ||
        (methodFilter === "bank" && payment.method === "bank_transfer") ||
        (methodFilter === "momo" &&
          (payment.method === "mtn_momo" || payment.method === "airtel_money")),
    )
    .filter(paymentMatchesSearch);
  const month = currentMonthKey();
  const verifiedThisMonth = db.payments.filter(
    (payment) =>
      payment.verification === "verified" &&
      payment.status === "completed" &&
      payment.date.startsWith(month),
  );
  const rejectedTransfers = db.payments.filter(
    (payment) => payment.status === "failed" && payment.verification === "rejected",
  );
  const rejected = rejectedTransfers;
  const awaiting = pending.reduce((sum, payment) => sum + payment.amount, 0);
  const verifiedAmount = verifiedThisMonth.reduce((sum, payment) => sum + payment.amount, 0);
  const rejectedAmount = rejectedTransfers.reduce((sum, payment) => sum + payment.amount, 0);
  const bankPending = pending
    .filter((payment) => payment.method === "bank_transfer")
    .filter(paymentMatchesSearch);
  const momoPending = pending
    .filter(
      (payment) => payment.method === "mtn_momo" || payment.method === "airtel_money",
    )
    .filter(paymentMatchesSearch);
  // When a search is active, preview lists show all matches instead of a fixed slice.
  const bankDisplayList = needle ? bankPending : bankPending.slice(0, 4);
  const momoDisplayList = needle ? momoPending : momoPending.slice(0, 4);

  if (!ready) {
    return (
      <>
        <PageHeader title="Verification queue" description="Loading pending payments…" />
        <LoadingPanel />
      </>
    );
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Verification queue"
        description="Review bank transfers and mobile money proofs before they count as collected rent."
        badge={<Badge variant="navy">Accountant</Badge>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard emphasis
          label="Awaiting verification"
          value={pending.length}
          hint={`${formatCurrency(awaiting)} in total`}
          icon={Clock3}
          tone="warning"
        />
        <StatCard
          label="Verified this month"
          value={formatCurrency(verifiedAmount, true)}
          hint={`${verifiedThisMonth.length} payments confirmed`}
          icon={BadgeCheck}
          tone="success"
        />
        <StatCard
          label="Bank transfers"
          value={bankPending.length}
          hint={`${formatCurrency(bankPending.reduce((sum, payment) => sum + payment.amount, 0), true)} awaiting`}
          icon={Landmark}
          tone="info"
        />
        <StatCard
          label="Rejected transfers"
          value={rejected.length}
          hint={`${formatCurrency(rejectedAmount, true)} not collected`}
          icon={X}
          tone="danger"
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-12">
        <div className="rounded-xl border border-warning/25 bg-warning/[0.055] px-4 py-3 xl:col-span-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
              <ShieldCheck className="size-4" />
            </span>
            <div className="flex-1">
              <p className="text-sm font-semibold">Verification protects the rent ledger</p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Pending amounts are excluded from collected rent. Rejected/failed transfers are recorded as rejected transfers and are never counted in verified collections.
              </p>
            </div>
            <Select value={methodFilter} onValueChange={setMethodFilter}>
              <SelectTrigger size="sm" className="h-8 w-[150px] bg-card text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All channels</SelectItem>
                <SelectItem value="bank">Bank transfers</SelectItem>
                <SelectItem value="momo">Mobile money</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="rounded-card bg-surface p-4 xl:col-span-4">
          <p className="text-sm font-semibold">Verification overview</p>
          <p className="text-xs text-muted-foreground">This month&apos;s verified vs queue and rejected</p>
          <div className="mt-2 flex flex-wrap items-center gap-3 sm:flex-nowrap">
            <div className="h-[140px] w-[140px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={[
                      { name: "Verified", value: verifiedThisMonth.length, color: "#16a34a" },
                      { name: "Pending", value: pending.length, color: "#d97706" },
                      { name: "Rejected", value: rejectedTransfers.length, color: "#dc2626" },
                    ].filter((d) => d.value > 0)}
                    dataKey="value"
                    innerRadius={38}
                    outerRadius={58}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {[
                      { name: "Verified", value: verifiedThisMonth.length, color: "#16a34a" },
                      { name: "Pending", value: pending.length, color: "#d97706" },
                      { name: "Rejected", value: rejectedTransfers.length, color: "#dc2626" },
                    ].filter((d) => d.value > 0).map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value, name) => [`${value} payment(s)`, String(name)]} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="min-w-0 flex-1 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-1.5 text-muted-foreground"><span className="size-2 rounded-full bg-[#16a34a]" />Verified</span><span className="font-medium">{verifiedThisMonth.length} · {formatCurrency(verifiedAmount, true)}</span></div>
              <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-1.5 text-muted-foreground"><span className="size-2 rounded-full bg-[#d97706]" />Pending</span><span className="font-medium">{pending.length} · {formatCurrency(awaiting, true)}</span></div>
              <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-1.5 text-muted-foreground"><span className="size-2 rounded-full bg-[#dc2626]" />Rejected</span><span className="font-medium">{rejectedTransfers.length} · {formatCurrency(rejectedAmount, true)}</span></div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5">
        <div className="mb-2.5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Payments to review</h2>
            <p className="text-xs text-muted-foreground">
              Approve or reject pending proofs. Approved payments are applied to invoices immediately.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-auto sm:max-w-[240px]">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search tenant, reference, invoice, method…"
                className="h-9 rounded-input bg-background pl-12 text-sm"
              />
            </div>
            <span className="text-xs text-muted-foreground">{filtered.length} shown</span>
          </div>
        </div>
        {filtered.length === 0 ? (
          <div className="rounded-card bg-surface">
            <EmptyState
              icon={BadgeCheck}
              title={needle ? "No matches" : "Queue is clear"}
              description={
                pending.length === 0
                  ? "Every submitted payment has been reviewed. New bank proofs will appear here."
                  : needle
                    ? "No pending payments match this search."
                    : "No pending payments match this channel filter."
              }
              action={
                methodFilter !== "all" || needle ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setMethodFilter("all");
                      setSearchQuery("");
                    }}
                  >
                    Show all
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {filtered.map((payment) => {
              const tenant = db.tenants.find((item) => item.id === payment.tenantId);
              const invoice = db.invoices.find((item) => item.id === payment.invoiceId);
              return (
                <div
                  key={payment.id}
                  className="rounded-card bg-surface p-4 transition hover:border-warning/30"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar className="size-9">
                        <AvatarFallback className="text-xs">
                          {initials(tenant?.name ?? "??")}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="text-sm font-semibold">{tenant?.name}</p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {payment.reference}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-display text-[18px] font-semibold">
                        {formatCurrency(payment.amount)}
                      </p>
                      <StatusBadge status="pending" label="Pending" className="mt-0.5 h-4 px-1.5 text-xs" />
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-muted/35 p-3 text-xs">
                    <div className="flex items-center gap-1.5">
                      {payment.method === "bank_transfer" ? (
                        <Landmark className="size-3 text-muted-foreground" />
                      ) : (
                        <Smartphone className="size-3 text-muted-foreground" />
                      )}
                      <span className="text-muted-foreground">{PAYMENT_METHOD_SHORT[payment.method]}</span>
                    </div>
                    <div className="text-right text-muted-foreground">{invoice?.number}</div>
                    <div>
                      <span className="text-muted-foreground">Submitted</span>{" "}
                      <span className="font-medium">{formatDate(payment.date)}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-muted-foreground">Method ref</span>{" "}
                      <span className="font-mono text-xs">{payment.reference.slice(-8)}</span>
                    </div>
                    {payment.bankName && (
                      <div className="col-span-2 flex items-center justify-between">
                        <span className="text-muted-foreground">Bank</span>
                        <span className="font-medium">{payment.bankName}</span>
                      </div>
                    )}
                    {payment.phone && (
                      <div className="col-span-2 flex items-center justify-between">
                        <span className="text-muted-foreground">Mobile number</span>
                        <span className="font-medium">{payment.phone}</span>
                      </div>
                    )}
                    <div className="col-span-2 flex items-center justify-between border-t border-border/70 pt-2">
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        <FileCheck2 className="size-3" />
                        {payment.proofName ?? "No proof document"}
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1.5 text-xs"
                        onClick={() =>
                          toast.message("Proof preview", {
                            description: payment.proofName
                              ? `${payment.proofName} would open in a document viewer. File preview is simulated.`
                              : "No proof file was attached to this payment.",
                          })
                        }
                      >
                        <Download className="size-3" /> Proof
                      </Button>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      className="h-8 flex-1 bg-success text-success-foreground hover:bg-success/90"
                      onClick={() => setApproveTarget(payment)}
                    >
                      <Check className="size-3.5" /> Approve
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 flex-1 text-destructive"
                      onClick={() => setRejectTarget(payment)}
                    >
                      <X className="size-3.5" /> Reject
                    </Button>
                    <Button variant="ghost" size="sm" className="h-8" asChild>
                      <Link href={`/accountant/invoices/${payment.invoiceId}`}>
                        <ArrowUpRight className="size-3.5" /> Invoice
                      </Link>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <SectionCard title="Bank transfers" description="Require statement matching before approval">
          <div className="divide-y divide-border/70">
            {bankDisplayList.map((payment) => {
              const tenant = db.tenants.find((item) => item.id === payment.tenantId);
              return (
                <div key={payment.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <Landmark className="size-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium">{tenant?.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {payment.bankName} · {payment.reference}
                    </p>
                  </div>
                  <p className="text-xs font-semibold">{formatCurrency(payment.amount, true)}</p>
                </div>
              );
            })}
            {bankPending.length === 0 && (
              <p className="px-5 py-8 text-center text-xs text-muted-foreground">
                {needle
                  ? "No bank transfers match this search."
                  : "No bank transfers awaiting review."}
              </p>
            )}
          </div>
        </SectionCard>

        <SectionCard title="Mobile money" description="Verify against merchant transaction history">
          <div className="divide-y divide-border/70">
            {momoDisplayList.map((payment) => {
              const tenant = db.tenants.find((item) => item.id === payment.tenantId);
              return (
                <div key={payment.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <Smartphone className="size-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium">{tenant?.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {payment.phone} · {formatDateTime(payment.createdAt)}
                    </p>
                  </div>
                  <p className="text-xs font-semibold">{formatCurrency(payment.amount, true)}</p>
                </div>
              );
            })}
            {momoPending.length === 0 && (
              <p className="px-5 py-8 text-center text-xs text-muted-foreground">
                {needle
                  ? "No mobile money payments match this search."
                  : "No mobile money payments awaiting review."}
              </p>
            )}
          </div>
        </SectionCard>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Banknote className="size-3.5" /> {pending.length} pending · {formatCurrency(awaiting)} not
          yet counted as collected
        </span>
        <span>{Object.values(VERIFICATION_LABELS).join(" · ")}</span>
      </div>

      <ConfirmDialog
        open={Boolean(approveTarget)}
        onOpenChange={(open) => !open && setApproveTarget(null)}
        title="Approve this payment?"
        description={
          approveTarget
            ? `${formatCurrency(approveTarget.amount)} from ${db.tenants.find((tenant) => tenant.id === approveTarget.tenantId)?.name} will be applied to the invoice and counted as collected.`
            : ""
        }
        confirmLabel="Approve payment"
        onConfirm={async () => {
          if (!approveTarget) return;
          try {
            await verifyPayment(approveTarget.id, "approve");
            toast.success("Payment verified", {
              description: `${formatCurrency(approveTarget.amount)} is now in the collected ledger.`,
            });
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not verify the payment.");
          }
          setApproveTarget(null);
        }}
      />

      {rejectTarget && (
        <ReasonDialog
          open
          onOpenChange={(open) => !open && setRejectTarget(null)}
          title="Reject this payment?"
          description="The payment will be marked failed. The tenant is notified and can submit a new proof."
          label="Reason for rejection"
          placeholder="e.g. The reference does not appear on the bank statement…"
          confirmLabel="Reject payment"
          variant="destructive"
          onSubmit={async (reason) => {
            try {
              await verifyPayment(rejectTarget.id, "reject", reason);
              toast.success("Payment rejected", {
                description: "The invoice balance was not changed.",
              });
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Could not reject the payment.");
            }
            setRejectTarget(null);
          }}
        />
      )}
    </div>
  );
}
