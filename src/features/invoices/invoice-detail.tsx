"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Ban,
  BellRing,
  CalendarClock,
  Download,
  FileBadge,
  FileText,
  MessageCircle,
  Pencil,
  ReceiptText,
  Send,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import type { Payment } from "@/types";
import { INVOICE_STATUS_LABELS, PAYMENT_METHOD_SHORT } from "@/lib/constants";
import { formatCurrency, formatDate, formatPercent, monthLabel } from "@/lib/utils";
import { invoiceBalance } from "@/lib/mock-data/analytics";
import { useDatabase } from "@/hooks/use-database";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { PrintButton } from "@/components/shared/print-button";
import { EmptyState } from "@/components/shared/states";
import { RentalInvoiceDocument } from "@/components/documents/rental-invoice";
import { PaymentReceiptDocument } from "@/components/documents/payment-receipt";
import { EbmReferencePanel } from "@/components/documents/ebm-panel";
import { downloadInvoicePdf, downloadReceiptPdf } from "@/lib/pdf/download";
import { RecordPaymentDialog } from "@/features/payments/record-payment-dialog";
import { EbmReferenceDialog } from "./ebm-reference-dialog";
import {
  setInvoiceStatus,
  updateInvoiceDetails,
} from "@/lib/services/invoices";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function InvoiceDetail({
  invoiceId,
  basePath,
  mode = "admin",
}: {
  invoiceId: string;
  basePath: "/admin" | "/accountant" | "/tenant";
  mode?: "admin" | "accountant" | "tenant";
}) {
  const db = useDatabase();
  const [payOpen, setPayOpen] = React.useState(false);
  const [ebmOpen, setEbmOpen] = React.useState(false);
  const [editOpen, setEditOpen] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [dueDate, setDueDate] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [receipt, setReceipt] = React.useState<Payment | null>(null);
  const invoice = db.invoices.find((item) => item.id === invoiceId);
  const tenant = invoice ? db.tenants.find((item) => item.id === invoice.tenantId) : undefined;
  const agreement = invoice ? db.agreements.find((item) => item.id === invoice.agreementId) : undefined;
  const payments = db.payments
    .filter((payment) => payment.invoiceId === invoiceId)
    .sort((a, b) => b.date.localeCompare(a.date));
  const confirmedPayments = payments.filter((payment) => payment.status === "completed");

  if (!invoice) {
    return (
      <div>
        <PageHeader title="Invoice not found" backHref={`${basePath}/invoices`} />
        <div className="rounded-card bg-surface">
          <EmptyState
            icon={ReceiptText}
            title="This invoice does not exist"
            description="The link may be incorrect, or the invoice was removed from the demo data."
            action={
              <Button asChild variant="outline" size="sm">
                <Link href={`${basePath}/invoices`}>Back to invoices</Link>
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const balance = invoiceBalance(invoice);
  const paidPercent = invoice.amount ? (invoice.amountPaid / invoice.amount) * 100 : 0;
  const canRecord = mode !== "tenant" && balance > 0;

  const downloadPdf = async () => {
    try {
      await downloadInvoicePdf(invoice, db);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not download invoice PDF.",
      );
    }
  };

  const shareOnWhatsApp = () => {
    const phone = (tenant?.phone ?? "").replace(/[^\d]/g, "");
    const organizationName = db.settings.organization.name || "our office";
    const message = [
      tenant?.name ? `Hello ${tenant.name},` : "Hello,",
      `Invoice ${invoice.number} from ${organizationName}.`,
      `Amount: ${formatCurrency(invoice.amount)}`,
      `Balance due: ${formatCurrency(balance)}`,
      `Due date: ${formatDate(invoice.dueDate)}`,
    ].join("\n");
    window.open(
      `https://wa.me/${phone}?text=${encodeURIComponent(message)}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  const openEdit = () => {
    setDueDate(invoice.dueDate);
    setNotes(invoice.notes ?? "");
    setEditOpen(true);
  };

  const saveEdit = async () => {
    try {
      await updateInvoiceDetails(invoice.id, { dueDate, notes });
      toast.success("Invoice updated");
      setEditOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update invoice.");
    }
  };

  const markSent = async () => {
    try {
      await setInvoiceStatus(invoice.id, "issued");
      toast.success("Invoice marked as sent");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update invoice.");
    }
  };

  const cancelInvoice = async () => {
    try {
      await setInvoiceStatus(invoice.id, "cancelled");
      toast.success("Invoice cancelled");
      setCancelOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not cancel invoice.");
    }
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        backHref={`${basePath}/invoices`}
        breadcrumbs={[
          { label: "Invoices", href: `${basePath}/invoices` },
          { label: invoice.number },
        ]}
        title={invoice.number}
        badge={<StatusBadge status={invoice.status} label={INVOICE_STATUS_LABELS[invoice.status]} />}
        description={`${tenant?.name ?? "Tenant"} · ${monthLabel(invoice.period)} rent`}
        actions={
          <>
            <PrintButton />
            <Button variant="outline" size="sm" onClick={() => void downloadPdf()}>
              <Download className="size-3.5" /> PDF
            </Button>
            <Button variant="outline" size="sm" onClick={shareOnWhatsApp}>
              <MessageCircle className="size-3.5" /> Share
            </Button>
            {mode === "tenant" && balance > 0 && (
              <Button size="sm" asChild>
                <Link href={`/tenant/pay?invoice=${invoice.id}`}>
                  <Wallet className="size-3.5" /> Pay now
                </Link>
              </Button>
            )}
            {canRecord && (
              <Button size="sm" onClick={() => setPayOpen(true)}>
                <Wallet className="size-3.5" /> Record payment
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard emphasis
          label="Invoice amount"
          value={formatCurrency(invoice.amount)}
          hint={`${invoice.lineItems.length} line item${invoice.lineItems.length === 1 ? "" : "s"}`}
          icon={FileText}
          tone="navy"
        />
        <StatCard
          label="Paid to date"
          value={formatCurrency(invoice.amountPaid)}
          hint={`${formatPercent(paidPercent)} of the invoice`}
          icon={Wallet}
          tone="success"
        />
        <StatCard
          label="Balance due"
          value={formatCurrency(balance)}
          hint={balance === 0 ? "Fully settled" : `Due ${formatDate(invoice.dueDate)}`}
          icon={CalendarClock}
          tone={balance === 0 ? "success" : "warning"}
        />
        <StatCard
          label="EBM reference"
          value={invoice.ebmReference ? "Recorded" : "Not recorded"}
          hint={invoice.ebmReference ?? "Issued externally — never generated here"}
          icon={FileBadge}
          tone={invoice.ebmReference ? "info" : "default"}
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          <SectionCard
            title="Rental invoice"
            description="The document sent to the tenant. Never presented as an EBM fiscal invoice."
            action={
              <Badge variant="navy">
                <FileText className="mr-1 size-3" /> Rental invoice
              </Badge>
            }
          >
            <div className="print-area px-4 pb-4 sm:px-5 sm:pb-5">
              <RentalInvoiceDocument invoice={invoice} tenant={tenant} />
            </div>
          </SectionCard>

          <SectionCard
            title="Payment history"
            description={`${confirmedPayments.length} confirmed payment${confirmedPayments.length === 1 ? "" : "s"} on this invoice`}
            action={
              canRecord ? (
                <Button variant="outline" size="sm" onClick={() => setPayOpen(true)}>
                  <Wallet className="size-3.5" /> Add payment
                </Button>
              ) : undefined
            }
          >
            <div className="divide-y divide-border/70">
              {payments.map((payment) => (
                <div key={payment.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <span
                    className={
                      payment.amount < 0
                        ? "flex size-8 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-destructive"
                        : payment.status === "completed"
                          ? "flex size-8 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success"
                          : payment.status === "pending"
                            ? "flex size-8 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning"
                            : "flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
                    }
                  >
                    <ReceiptText className="size-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium">
                      {payment.reference} · {PAYMENT_METHOD_SHORT[payment.method]}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(payment.date)}
                      {payment.verifiedBy ? ` · verified by ${payment.verifiedBy}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`text-xs font-semibold ${payment.amount < 0 ? "text-destructive" : ""}`}>
                      {formatCurrency(payment.amount)}
                    </p>
                    <div className="mt-0.5 flex items-center justify-end gap-1">
                      <StatusBadge status={payment.status} className="h-4 px-1.5 text-xs" />
                      {payment.verification === "pending" && (
                        <Badge variant="warning" className="h-4 px-1.5 text-xs">
                          Verify
                        </Badge>
                      )}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setReceipt(payment)}
                  >
                    Receipt <ArrowRight className="size-3" />
                  </Button>
                </div>
              ))}
              {payments.length === 0 && (
                <p className="px-5 py-10 text-center text-xs text-muted-foreground">
                  No payments have been recorded against this invoice.
                </p>
              )}
            </div>
            <div className="border-t border-border px-5 py-3">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Collection progress</span>
                <span className="font-medium">{formatPercent(paidPercent)}</span>
              </div>
              <Progress value={paidPercent} className="h-1.5" />
            </div>
          </SectionCard>

          {invoice.notes && (
            <SectionCard title="Internal notes" description="Visible to administrators and accountants">
              <p className="px-5 pb-5 text-xs leading-relaxed text-muted-foreground">
                {invoice.notes}
              </p>
            </SectionCard>
          )}
        </div>

        <div className="space-y-4 xl:col-span-4">
          {mode !== "tenant" && (
            <SectionCard title="Invoice actions" description="Manage this invoice">
              <div className="space-y-2 px-5 pb-5">
                {canRecord && (
                  <Button className="w-full justify-start" size="sm" onClick={() => setPayOpen(true)}>
                    <Wallet className="size-3.5" /> Record payment
                  </Button>
                )}
                {invoice.status !== "cancelled" && (
                  <Button
                    variant="outline"
                    className="w-full justify-start"
                    size="sm"
                    onClick={openEdit}
                  >
                    <Pencil className="size-3.5" /> Edit invoice
                  </Button>
                )}
                {invoice.status === "draft" && (
                  <Button
                    variant="outline"
                    className="w-full justify-start"
                    size="sm"
                    onClick={() => void markSent()}
                  >
                    <Send className="size-3.5" /> Mark sent
                  </Button>
                )}
                {invoice.status !== "cancelled" && invoice.amountPaid === 0 && (
                  <Button
                    variant="outline"
                    className="w-full justify-start text-danger-ink"
                    size="sm"
                    onClick={() => setCancelOpen(true)}
                  >
                    <Ban className="size-3.5" /> Cancel invoice
                  </Button>
                )}
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  size="sm"
                  onClick={() => setEbmOpen(true)}
                >
                  <FileBadge className="size-3.5" />
                  {invoice.ebmReference ? "Update EBM reference" : "Record EBM reference"}
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  size="sm"
                  onClick={() =>
                    toast.message("Reminder queued", {
                      description: `A payment reminder for ${invoice.number} has been recorded.`,
                    })
                  }
                >
                  <BellRing className="size-3.5" /> Send payment reminder
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  size="sm"
                  onClick={async () => {
                    try {
                      await downloadInvoicePdf(invoice, db);
                    } catch (error) {
                      toast.error(error instanceof Error ? error.message : "Could not download invoice PDF.");
                    }
                  }}
                >
                  <Download className="size-3.5" /> Download invoice PDF
                </Button>
              </div>
            </SectionCard>
          )}

          <EbmReferencePanel
            invoice={invoice}
            onRecord={mode === "tenant" ? undefined : () => setEbmOpen(true)}
          />

          <SectionCard title="Invoice details">
            <div className="px-5 pb-5">
              <dl className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Tenant</dt>
                  <dd className="text-right font-medium">
                    {mode === "admin" ? (
                      <Link href={`/admin/tenants/${invoice.tenantId}`} className="hover:underline">
                        {tenant?.name}
                      </Link>
                    ) : (
                      tenant?.name
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Agreement</dt>
                  <dd className="font-mono text-xs">{agreement?.reference ?? "—"}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Billing period</dt>
                  <dd className="font-medium">{monthLabel(invoice.period)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Issued</dt>
                  <dd>{formatDate(invoice.issueDate, "long")}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Due</dt>
                  <dd>{formatDate(invoice.dueDate, "long")}</dd>
                </div>

                <Separator />
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Deposit on file</dt>
                  <dd>{agreement ? formatCurrency(agreement.deposit) : "—"}</dd>
                </div>
              </dl>
            </div>
          </SectionCard>

          <div className="rounded-card bg-surface px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-medium">
              <ShieldCheck className="size-3.5 text-success" /> Document integrity
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Rental invoices and payment receipts are generated by Genzura. EBM fiscal invoices are
              issued externally and only referenced here.
            </p>
          </div>
        </div>
      </div>

      {payOpen && (
        <RecordPaymentDialog
          defaultInvoiceId={invoice.id}
          actor={mode === "accountant" ? "Accountant" : "Administrator"}
          onClose={() => setPayOpen(false)}
        />
      )}
      {ebmOpen && <EbmReferenceDialog invoice={invoice} onClose={() => setEbmOpen(false)} />}

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit invoice</DialogTitle>
            <DialogDescription>
              Update the due date or internal notes. Line items and amounts are unchanged.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="invoice-due-date">Due date</Label>
              <Input
                id="invoice-due-date"
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="invoice-notes">Internal notes</Label>
              <Textarea
                id="invoice-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Visible to administrators and accountants."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void saveEdit()}>Save changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel this invoice?"
        description={`${invoice.number} will be marked as cancelled. It stays in history and no payment is changed.`}
        confirmLabel="Cancel invoice"
        cancelLabel="Keep invoice"
        variant="destructive"
        onConfirm={() => void cancelInvoice()}
      />

      {receipt && (
        <Dialog open onOpenChange={(open) => !open && setReceipt(null)}>
          <DialogContent className="max-h-[92dvh] overflow-y-auto p-0 sm:max-w-lg">
            <div className="p-4 pb-0">
              <DialogHeader>
                <DialogTitle>Payment receipt</DialogTitle>
                <DialogDescription>
                  A receipt confirms money received. It is separate from both the rental invoice and
                  any EBM fiscal invoice.
                </DialogDescription>
              </DialogHeader>
            </div>
            <div className="p-2 sm:p-4">
              <PaymentReceiptDocument payment={receipt} />
            </div>
            <div className="flex justify-end gap-2 border-t border-border p-4">
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    await downloadReceiptPdf(receipt, db);
                  } catch (error) {
                    toast.error(error instanceof Error ? error.message : "Could not download receipt PDF.");
                  }
                }}
              >
                <Download className="size-3.5" /> Download
              </Button>
              <Button size="sm" onClick={() => setReceipt(null)}>
                Close
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
