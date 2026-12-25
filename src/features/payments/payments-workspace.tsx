"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Check,
  Clock3,
  Download,
  Landmark,
  MoreHorizontal,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import type { Payment } from "@/types";
import {
  PAYMENT_METHOD_SHORT,
  PAYMENT_STATUS_LABELS,
  VERIFICATION_LABELS,
} from "@/lib/constants";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils";
import { reversePayment, verifyPayment } from "@/lib/services";
import { useDatabase, usePageReady } from "@/hooks/use-database";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { SectionCard } from "@/components/shared/section-card";
import { PrintButton } from "@/components/shared/print-button";
import { ConfirmDialog, ReasonDialog } from "@/components/shared/confirm-dialog";
import { LoadingPanel } from "@/components/shared/states";
import { DataTable, type DataTableColumn } from "@/components/tables/data-table";
import { RecordPaymentDialog } from "./record-payment-dialog";
import { PaymentReceiptDocument } from "@/components/documents/payment-receipt";
import { downloadReceiptPdf } from "@/lib/pdf/download";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function PaymentsWorkspace({
  basePath,
  mode = "admin",
}: {
  basePath: "/admin" | "/accountant";
  mode?: "admin" | "accountant";
}) {
  const db = useDatabase();
  const ready = usePageReady();
  const router = useRouter();
  const [methodFilter, setMethodFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [verificationFilter, setVerificationFilter] = React.useState("all");
  const [recordOpen, setRecordOpen] = React.useState(false);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [approveTarget, setApproveTarget] = React.useState<Payment | null>(null);
  const [rejectTarget, setRejectTarget] = React.useState<Payment | null>(null);
  const [reverseTarget, setReverseTarget] = React.useState<Payment | null>(null);

  const selected = db.payments.find((payment) => payment.id === selectedId);
  const rows = [...db.payments].sort((a, b) => b.date.localeCompare(a.date));
  const filtered = rows.filter(
    (payment) =>
      (methodFilter === "all" || payment.method === methodFilter) &&
      (statusFilter === "all" || payment.status === statusFilter) &&
      (verificationFilter === "all" || payment.verification === verificationFilter),
  );
  const confirmed = rows.filter((payment) => payment.status === "completed");
  const collected = confirmed.reduce((sum, payment) => sum + payment.amount, 0);
  const pending = rows.filter((payment) => payment.verification === "pending");
  const pendingAmount = pending.reduce((sum, payment) => sum + payment.amount, 0);
  const rejectedTransfers = rows.filter(
    (payment) => payment.status === "failed" && payment.verification === "rejected",
  );
  const failedOther = rows.filter(
    (payment) => payment.status === "failed" && payment.verification !== "rejected",
  );
  const reversals = rows.filter((payment) => payment.amount < 0);
  const statusChartData = [
    { name: "Verified", value: confirmed.length, amount: collected, color: "var(--chart-1)" },
    { name: "Pending", value: pending.length, amount: pendingAmount, color: "var(--chart-2)" },
    {
      name: "Rejected",
      value: rejectedTransfers.length,
      amount: rejectedTransfers.reduce((s, p) => s + p.amount, 0),
      color: "var(--chart-3)",
    },
    {
      name: "Failed",
      value: failedOther.length,
      amount: failedOther.reduce((s, p) => s + p.amount, 0),
      color: "var(--muted-foreground)",
    },
  ].filter(
    (item) =>
      item.value > 0 ||
      item.name === "Verified" ||
      item.name === "Pending" ||
      item.name === "Rejected",
  );

  const columns: DataTableColumn<Payment>[] = [
    {
      id: "payment",
      header: "Payment",
      sortValue: (payment) => payment.reference,
      cell: (payment) => {
        const tenant = db.tenants.find((item) => item.id === payment.tenantId);
        const invoice = db.invoices.find((item) => item.id === payment.invoiceId);
        return (
          <div className="flex items-center gap-3">
            <span
              className={
                payment.amount < 0
                  ? "flex size-10 shrink-0 items-center justify-center rounded-pill bg-danger-soft text-danger-ink"
                  : "flex size-10 shrink-0 items-center justify-center rounded-pill bg-primary-soft text-primary"
              }
            >
              {payment.method === "bank_transfer" ? (
                <Landmark className="size-4" />
              ) : payment.method === "cash" || payment.method === "cheque" ? (
                <Banknote className="size-4" />
              ) : (
                <Smartphone className="size-4" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium">{tenant?.name ?? "Unknown tenant"}</p>
              <p className="truncate font-mono text-xs text-muted-foreground">
                {payment.reference} · {invoice?.number ?? "No invoice"}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      id: "method",
      header: "Method",
      sortValue: (payment) => payment.method,
      cell: (payment) => (
        <div>
          <p className="text-sm">{PAYMENT_METHOD_SHORT[payment.method]}</p>
          <p className="text-xs text-muted-foreground">{formatDate(payment.date)}</p>
        </div>
      ),
    },
    {
      id: "amount",
      header: "Amount",
      align: "right",
      sortValue: (payment) => payment.amount,
      cell: (payment) => (
        <span className={`text-sm font-semibold ${payment.amount < 0 ? "text-danger-ink" : ""}`}>
          {formatCurrency(payment.amount)}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      sortValue: (payment) => payment.status,
      cell: (payment) => (
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={payment.status} label={PAYMENT_STATUS_LABELS[payment.status]} />
          {payment.verification === "pending" && <Badge variant="warning">Needs review</Badge>}
        </div>
      ),
    },
    {
      id: "verified",
      header: "Verified by",
      cell: (payment) => (
        <span className="text-xs text-muted-foreground">
          {payment.verifiedBy ?? (payment.verification === "pending" ? "Awaiting review" : "—")}
        </span>
      ),
    },
    {
      id: "actions",
      header: "",
      align: "right",
      cell: (payment) => (
        <div onClick={(event) => event.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm">
                <MoreHorizontal className="size-4" />
                <span className="sr-only">Payment actions</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setSelectedId(payment.id)}>
                <ArrowRight /> View details
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push(`${basePath}/invoices/${payment.invoiceId}`)}>
                <ArrowUpRight /> Open invoice
              </DropdownMenuItem>
              {payment.verification === "pending" && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setApproveTarget(payment)}>
                    <Check /> Approve payment
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onClick={() => setRejectTarget(payment)}>
                    <X /> Reject payment
                  </DropdownMenuItem>
                </>
              )}
              {payment.status === "completed" && payment.amount > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => setReverseTarget(payment)}>
                    <RotateCcw /> Record correction
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  if (!ready) {
    return (
      <>
        <PageHeader title="Payments" description="Loading the payment ledger…" />
        <LoadingPanel />
      </>
    );
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        title={mode === "accountant" ? "Payment history" : "Payments"}
        description="Every confirmed, pending, failed and reversed transaction — originals are never deleted."
        badge={mode === "accountant" ? <Badge variant="navy">Finance</Badge> : undefined}
        actions={
          <Button
            size="sm"
            variant={mode === "accountant" && pending.length > 0 ? "outline" : "default"}
            onClick={() => setRecordOpen(true)}
          >
            <Wallet className="size-4" /> Record payment
          </Button>
        }
      />

      {mode === "accountant" && pending.length > 0 && (
        <div className="mb-6 flex flex-col gap-4 rounded-card bg-warning-soft p-4 sm:flex-row sm:items-center sm:gap-6">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-pill bg-warning/10 text-warning">
            <Clock3 className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-warning-ink">
              {pending.length} payment{pending.length === 1 ? "" : "s"} waiting for verification
            </p>
            <p className="mt-1 text-sm text-warning-ink">
              {formatCurrency(pendingAmount)} is not counted as collected until it is reviewed.
            </p>
          </div>
          <Button size="sm" asChild className="shrink-0">
            <Link href="/accountant/verify">
              Review payments <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard emphasis
          label="Confirmed collections"
          value={formatCurrency(collected, true)}
          hint={`${confirmed.length} completed transactions`}
          icon={ShieldCheck}
          tone="success"
        />
        <StatCard
          label="Awaiting verification"
          value={formatCurrency(pendingAmount, true)}
          hint={`${pending.length} payments · excluded from collected`}
          icon={Clock3}
          tone="warning"
        />
        <StatCard
          label="Rejected transfers"
          value={rejectedTransfers.length}
          hint={`${formatCurrency(rejectedTransfers.reduce((sum, payment) => sum + payment.amount, 0), true)} not collected`}
          icon={X}
          tone="danger"
        />
        <StatCard
          label="Corrections"
          value={reversals.length}
          hint={`${formatCurrency(reversals.reduce((sum, payment) => sum + payment.amount, 0), true)} reversed`}
          icon={RotateCcw}
          tone="default"
        />
      </div>

      <div className="mt-6 space-y-6">
        <section>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-semibold tracking-[-0.02em]">
                Payment ledger
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Track every transaction, verify pending transfers, and open receipts or related
                invoices.
              </p>
            </div>
            <Badge variant="neutral">
              {filtered.length} shown · {rows.length} total
            </Badge>
          </div>

          <DataTable
            data={filtered}
            columns={columns}
            getRowId={(payment) => payment.id}
            getSearchText={(payment) => {
              const tenant = db.tenants.find((item) => item.id === payment.tenantId);
              const invoice = db.invoices.find((item) => item.id === payment.invoiceId);
              return `${payment.reference} ${tenant?.name ?? ""} ${invoice?.number ?? ""}`;
            }}
            searchPlaceholder="Search by reference, tenant or invoice…"
            onRowClick={(payment) => setSelectedId(payment.id)}
            emptyTitle="No payments match"
            emptyDescription="Adjust the filters or record a new payment."
            emptyAction={
              <Button variant="outline" size="sm" onClick={() => setRecordOpen(true)}>
                <Wallet className="size-4" /> Record payment
              </Button>
            }
            toolbar={
              <>
                <Select value={methodFilter} onValueChange={setMethodFilter}>
                  <SelectTrigger size="sm" className="h-9 w-[150px] bg-background text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All methods</SelectItem>
                    {Object.entries(PAYMENT_METHOD_SHORT).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger size="sm" className="h-9 w-[140px] bg-background text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    {Object.entries(PAYMENT_STATUS_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={verificationFilter} onValueChange={setVerificationFilter}>
                  <SelectTrigger size="sm" className="h-9 w-[160px] bg-background text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All verification</SelectItem>
                    {Object.entries(VERIFICATION_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {(methodFilter !== "all" ||
                  statusFilter !== "all" ||
                  verificationFilter !== "all") && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setMethodFilter("all");
                      setStatusFilter("all");
                      setVerificationFilter("all");
                    }}
                  >
                    Clear filters
                  </Button>
                )}
              </>
            }
          />
        </section>

        <div className="grid gap-6 xl:grid-cols-12">
          <SectionCard
            className="xl:col-span-8"
            title="Payment mix"
            description="Counts by outcome. Only verified payments count as collected."
          >
            <div className="px-6 pb-6">
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={statusChartData}
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="var(--border)"
                    />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      tickLine={false}
                      axisLine={false}
                      width={28}
                    />
                    <Tooltip
                      formatter={(value, _name, item) => {
                        const payload = item?.payload as { amount?: number } | undefined;
                        return [
                          `${value} payment(s) · ${formatCurrency(payload?.amount ?? 0, true)}`,
                          "",
                        ];
                      }}
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid var(--border)",
                        background: "var(--popover)",
                        color: "var(--popover-foreground)",
                        fontSize: 12,
                        boxShadow: "var(--shadow-card)",
                      }}
                    />
                    <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                      {statusChartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {statusChartData.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-3 rounded-xl bg-background px-4 py-3"
                  >
                    <span className="flex items-center gap-2 text-sm">
                      <span
                        className="size-2.5 rounded-pill"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.name}
                    </span>
                    <span className="text-right text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{item.value}</span> ·{" "}
                      {formatCurrency(item.amount, true)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </SectionCard>

          <SectionCard
            className="xl:col-span-4"
            title="What each status means"
            description="Plain-language guide"
          >
            <div className="space-y-4 px-6 pb-6">
              <div>
                <Badge variant="success">Verified</Badge>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Counts as collected and reduces the invoice balance.
                </p>
              </div>
              <div>
                <Badge variant="warning">Pending</Badge>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Waiting for review. It is not counted as collected yet.
                </p>
              </div>
              <div>
                <Badge variant="danger">Rejected or failed</Badge>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Not collected. The invoice balance stays unchanged.
                </p>
              </div>
              <div>
                <Badge variant="neutral">Correction</Badge>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  A reversal entry. The original payment is kept for the audit trail.
                </p>
              </div>
              {mode === "accountant" && (
                <Button variant="outline" size="sm" className="w-full" asChild>
                  <Link href="/accountant/verify">
                    Open verification queue <ArrowRight className="size-4" />
                  </Link>
                </Button>
              )}
            </div>
          </SectionCard>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-2">
          <RotateCcw className="size-4" />
          Confirmed payments are corrected with a reversal entry, never edited or deleted.
        </span>
        <span>{rows.length} transactions</span>
      </div>

      {recordOpen && (
        <RecordPaymentDialog
          actor={mode === "accountant" ? "Accountant" : "Administrator"}
          onClose={() => setRecordOpen(false)}
        />
      )}

      {selected && (
        <Sheet open onOpenChange={(open) => !open && setSelectedId(null)}>
          <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-lg">
            <div className="p-6">
              <SheetHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                      Payment
                    </p>
                    <SheetTitle className="mt-1 font-mono text-[15px]">{selected.reference}</SheetTitle>
                    <SheetDescription>
                      {db.tenants.find((item) => item.id === selected.tenantId)?.name} ·{" "}
                      {db.invoices.find((item) => item.id === selected.invoiceId)?.number}
                    </SheetDescription>
                  </div>
                  <StatusBadge
                    status={selected.status}
                    label={PAYMENT_STATUS_LABELS[selected.status]}
                  />
                </div>
              </SheetHeader>
            </div>

            <div className="space-y-4 p-4 sm:p-6">
              {selected.verification === "pending" ? (
                <div className="overflow-hidden rounded-card bg-warning-soft text-warning-ink">
                  <div className="h-1 bg-warning" />
                  <div className="p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.08em]">
                          Proof of payment · awaiting verification
                        </p>
                        <p className="mt-3 break-words font-display text-2xl font-semibold leading-tight text-foreground sm:text-3xl sm:leading-none">
                          {formatCurrency(selected.amount)}
                        </p>
                      </div>
                      <span className="flex size-10 items-center justify-center rounded-pill bg-warning/10 text-warning">
                        <Clock3 className="size-5" />
                      </span>
                    </div>
                    <div className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
                      <div>
                        <p className="text-xs uppercase tracking-wide">Method</p>
                        <p className="mt-1 font-medium text-foreground">
                          {PAYMENT_METHOD_SHORT[selected.method]}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wide">Bank</p>
                        <p className="mt-1 font-medium text-foreground">
                          {selected.bankName ?? "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wide">Proof document</p>
                        <p className="mt-1 font-medium text-foreground">
                          {selected.proofName ?? "Not attached"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wide">Submitted</p>
                        <p className="mt-1 font-medium text-foreground">
                          {formatDate(selected.date)}
                        </p>
                      </div>
                    </div>
                    <p className="mt-6 rounded-xl bg-background/60 px-4 py-3 text-xs leading-5">
                      This payment does not count toward collected rent until the accountant
                      verifies the bank statement or proof.
                    </p>
                  </div>
                </div>
              ) : selected.status === "failed" ? (
                <div className="overflow-hidden rounded-card bg-danger-soft text-danger-ink">
                  <div className="h-1 bg-destructive" />
                  <div className="p-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em]">
                      Failed transaction
                    </p>
                    <p className="mt-3 break-words font-display text-2xl font-semibold leading-tight text-foreground sm:text-3xl sm:leading-none">
                      {formatCurrency(selected.amount)}
                    </p>
                    <p className="mt-3 text-sm leading-6">
                      {selected.notes ??
                        "This payment did not complete and no invoice balance was changed."}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs">
                      <span>{PAYMENT_METHOD_SHORT[selected.method]}</span>
                      <span>{formatDate(selected.date)}</span>
                      <span>{selected.phone ?? selected.bankName ?? ""}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="print-area">
                  <PaymentReceiptDocument payment={selected} />
                </div>
              )}

              <div className="rounded-card bg-surface p-4 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Verification</span>
                  <StatusBadge
                    status={
                      selected.verification === "pending"
                        ? "pending"
                        : selected.verification === "not_required"
                          ? "completed"
                          : selected.verification
                    }
                    label={VERIFICATION_LABELS[selected.verification]}
                  />
                </div>
                {selected.verifiedAt && (
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <span className="text-muted-foreground">Verified at</span>
                    <span>{formatDateTime(selected.verifiedAt)}</span>
                  </div>
                )}
                {selected.notes && !selected.status.includes("failed") && (
                  <p className="mt-3 border-t border-border pt-3 text-xs leading-5 text-muted-foreground">
                    {selected.notes}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2">
                {selected.verification === "pending" && (
                  <>
                    <Button
                      size="sm"
                      onClick={() => setApproveTarget(selected)}
                      className="w-full justify-start"
                    >
                      <Check className="size-3.5" /> Approve and mark as collected
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setRejectTarget(selected)}
                      className="w-full justify-start text-destructive"
                    >
                      <X className="size-3.5" /> Reject transfer
                    </Button>
                  </>
                )}
                {selected.status === "completed" && selected.amount > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setReverseTarget(selected)}
                    className="w-full justify-start"
                  >
                    <RotateCcw className="size-3.5" /> Record correction / reversal
                  </Button>
                )}
                <Button variant="outline" size="sm" className="w-full justify-start" asChild>
                  <Link href={`${basePath}/invoices/${selected.invoiceId}`}>
                    <ArrowUpRight className="size-3.5" /> Open invoice
                  </Link>
                </Button>
                {selected.status === "completed" && (
                  <>
                    <PrintButton className="w-full justify-start">Print receipt</PrintButton>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full justify-start"
                      onClick={async () => {
                        try {
                          await downloadReceiptPdf(selected, db);
                        } catch (error) {
                          toast.error(error instanceof Error ? error.message : "Could not download receipt PDF.");
                        }
                      }}
                    >
                      <Download className="size-3.5" /> Download receipt
                    </Button>
                  </>
                )}
              </div>
            </div>
          </SheetContent>
        </Sheet>
      )}

      <ConfirmDialog
        open={Boolean(approveTarget)}
        onOpenChange={(open) => !open && setApproveTarget(null)}
        title="Approve this payment?"
        description={
          approveTarget
            ? `${formatCurrency(approveTarget.amount)} from ${db.tenants.find((tenant) => tenant.id === approveTarget.tenantId)?.name} will be marked as collected and applied to the invoice.`
            : ""
        }
        confirmLabel="Approve payment"
        onConfirm={async () => {
          if (!approveTarget) return;
          try {
            await verifyPayment(approveTarget.id, "approve");
            toast.success("Payment verified", {
              description: `${formatCurrency(approveTarget.amount)} now counts as collected.`,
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
          description="The transfer will be marked as failed and the tenant will be notified. The original record is kept."
          label="Reason for rejection"
          placeholder="e.g. No matching credit on the bank statement…"
          confirmLabel="Reject payment"
          variant="destructive"
          onSubmit={async (reason) => {
            try {
              await verifyPayment(rejectTarget.id, "reject", reason);
              toast.success("Payment rejected", {
                description: "The invoice balance is unchanged.",
              });
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Could not reject the payment.");
            }
            setRejectTarget(null);
          }}
        />
      )}

      {reverseTarget && (
        <ReasonDialog
          open
          onOpenChange={(open) => !open && setReverseTarget(null)}
          title="Record a payment correction?"
          description="A negative reversal entry will be added. The original payment is never edited or deleted."
          label="Reason for correction"
          placeholder="e.g. Payment was applied to the wrong invoice…"
          confirmLabel="Record correction"
          variant="destructive"
          onSubmit={async (reason) => {
            try {
              await reversePayment(reverseTarget.id, reason);
              toast.success("Correction recorded", {
                description: "The payment was corrected and the invoice balance recalculated.",
              });
              setReverseTarget(null);
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Could not record the correction.");
            }
          }}
        />
      )}
    </div>
  );
}
