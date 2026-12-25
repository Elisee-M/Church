"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Landmark,
  ReceiptText,
  Smartphone,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { formatCurrency, formatDate, monthLabel } from "@/lib/utils";
import { getTenantSummary, invoiceBalance } from "@/lib/mock-data/analytics";
import { submitBankTransferProof } from "@/lib/services";
import { buildDocumentPath, uploadDocument } from "@/lib/storage/documents";
import { createClient } from "@/lib/supabase/client";
import { requireActiveOrganizationId } from "@/lib/organizations/client";
import {
  bankProofSchema,
  type BankProofFormValues,
} from "@/lib/validations/schemas";
import { useDatabase, usePageReady } from "@/hooks/use-database";
import { useCurrentTenantId } from "@/hooks/use-current-tenant";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState, LoadingPanel } from "@/components/shared/states";
import { Field } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function TenantPay() {
  const db = useDatabase();
  const ready = usePageReady();
  const searchParams = useSearchParams();
  const requestedInvoice = searchParams.get("invoice");
  const tenantId = useCurrentTenantId();
  const summary = React.useMemo(() => getTenantSummary(db, tenantId), [db, tenantId]);
  const openInvoices = React.useMemo(
    () => summary.invoices.filter((item) => invoiceBalance(item) > 0),
    [summary.invoices],
  );
  const [invoiceId, setInvoiceId] = React.useState("");
  const [bankSubmitted, setBankSubmitted] = React.useState(false);
  const [proofFile, setProofFile] = React.useState<File | null>(null);

  const invoice = React.useMemo(() => {
    const selected = openInvoices.find((item) => item.id === invoiceId);
    if (selected) return selected;
    if (requestedInvoice) {
      const requested = openInvoices.find((item) => item.id === requestedInvoice);
      if (requested) return requested;
    }
    return openInvoices[0];
  }, [openInvoices, invoiceId, requestedInvoice]);
  const balance = invoice ? invoiceBalance(invoice) : 0;

  const bankForm = useForm<BankProofFormValues>({
    resolver: zodResolver(bankProofSchema),
    defaultValues: {
      method: "bank_transfer",
      bankName: "",
      reference: "",
      amount: 0,
      proofName: "",
      cashReceivedBy: "",
    },
  });
  const bankMethod = useWatch({ control: bankForm.control, name: "method" });

  React.useEffect(() => {
    if (!invoice?.id) return;
    bankForm.reset({
      method: "bank_transfer",
      bankName: db.settings.payments.bankName ?? "",
      reference: "",
      amount: balance,
      proofName: "",
      cashReceivedBy: "",
    });
  }, [invoice?.id, balance, db.settings.payments.bankName, bankForm]);

  if (!ready) {
    return (
      <>
        <PageHeader title="Make a payment" description="Loading your payment optionsâ€¦" />
        <LoadingPanel />
      </>
    );
  }

  if (openInvoices.length === 0) {
    return (
      <div className="animate-fade-in">
        <PageHeader
          title="Make a payment"
          description="Settle an invoice using mobile money or submit a bank transfer proof."
        />
        <div className="rounded-card bg-surface">
          <EmptyState
            icon={CheckCircle2}
            title="You're all caught up"
            description="There are no invoices with an outstanding balance. Receipts are available under My payments."
            action={
              <Button asChild variant="outline" size="sm">
                <Link href="/tenant/payments">
                  View payments <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const submitBank = bankForm.handleSubmit(async (values) => {
    if (!invoice) return;
    try {
      let proofPath: string | undefined;
      if (values.method !== "cash" && proofFile) {
        const organizationId = await requireActiveOrganizationId(createClient());
        const path = buildDocumentPath(
          [organizationId, "tenants", invoice.tenantId, "payment-proofs", invoice.id],
          proofFile.name,
        );
        const uploaded = await uploadDocument({ bucket: "payment-proofs", path, file: proofFile });
        proofPath = uploaded.path;
      }
      await submitBankTransferProof({
        invoiceId: invoice.id,
        amount: values.amount,
        method: values.method,
        bankName: values.method === "bank_transfer" ? values.bankName : undefined,
        reference: values.method === "cash" ? "" : (values.reference ?? ""),
        proofName: values.method === "cash" ? undefined : (proofFile?.name || values.proofName || undefined),
        proofPath,
        cashReceivedBy: values.method === "cash" ? values.cashReceivedBy : undefined,
      });
      setBankSubmitted(true);
      toast.success(values.method === "cash" ? "Cash payment submitted" : "Proof submitted", {
        description:
          values.method === "cash"
            ? "Your cash payment has been submitted and is awaiting verification."
            : "Your payment proof is awaiting accountant verification and is not counted as collected yet.",
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not submit payment.");
    }
  });

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Make a payment"
        description="Report a mobile money, bank transfer or cash payment. The finance team verifies it before your balance changes."
        badge={<Badge variant="warning">Verification required</Badge>}
      />

      <div className="grid gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-7">
          <SectionCard title="1. Choose an invoice" description="Select the invoice and amount to pay">
            <div className="space-y-4 px-4 pb-4 sm:px-6 sm:pb-6">
              <Field label="Invoice">
                <Select
                  value={invoice?.id}
                  onValueChange={(value) => {
                    setInvoiceId(value);
                    setProofFile(null);
                    const next = summary.invoices.find((item) => item.id === value);
                    if (next) {
                      bankForm.setValue("amount", invoiceBalance(next));
                    }
                    setBankSubmitted(false);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {openInvoices.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.number} Â· {monthLabel(item.period)} Â· {formatCurrency(invoiceBalance(item))}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              {invoice && (
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-background p-3 sm:gap-3 sm:p-4">
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground sm:text-xs">Invoice</p>
                    <p className="mt-0.5 break-words text-[11px] font-medium sm:text-xs">
                      {formatCurrency(invoice.amount)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground sm:text-xs">Paid</p>
                    <p className="mt-0.5 break-words text-[11px] font-medium text-success sm:text-xs">
                      {formatCurrency(invoice.amountPaid)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground sm:text-xs">Balance</p>
                    <p className="mt-0.5 break-words text-[11px] font-semibold text-warning sm:text-xs">
                      {formatCurrency(balance)}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </SectionCard>
            <SectionCard
              title="3. Submit bank transfer proof"
              description={bankMethod === "cash" ? "Submit your cash payment amount and who received it. No proof or other details required." : "Transfers and payments are reviewed by the finance team before they count as paid."}
              action={<Badge variant="warning">Verification required</Badge>}
            >
              <div className="px-4 pb-4 sm:px-6 sm:pb-6">
                {bankSubmitted ? (
                  <div className="rounded-card bg-warning-soft p-6 text-center">
                    <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-warning/10 text-warning">
                      <Landmark className="size-5" />
                    </span>
                    <p className="mt-3 text-[14px] font-semibold">Proof submitted for verification</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      The accountant will match your transfer against the bank statement. You can track
                      the status under My payments.
                    </p>
                    <div className="mt-4 flex justify-center gap-2">
                      <Button size="sm" asChild>
                        <Link href="/tenant/payments">
                          Track payment <ArrowRight className="size-3.5" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={submitBank} className="space-y-4" noValidate>
                    <div className="rounded-xl bg-background p-4 text-sm">
                      <p className="font-medium">Transfer to</p>
                      <p className="mt-1 font-mono text-xs">{db.settings.payments.bankAccountName}</p>
                      <p className="text-muted-foreground">
                        {db.settings.payments.bankName} Â· {db.settings.payments.bankAccount}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Use your invoice number as the transfer narration where possible.
                      </p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label={bankMethod === "cash" ? "Amount" : "Amount transferred"} htmlFor="bank-amount" error={bankForm.formState.errors.amount?.message}>
                        <Input
                          id="bank-amount"
                          type="number"
                          min={1}
                          step={1000}
                          {...bankForm.register("amount", { valueAsNumber: true })}
                        />
                      </Field>
                      <Field label="Payment method" htmlFor="bank-method" error={bankForm.formState.errors.method?.message}>
                        <Select
                          value={bankMethod}
                          onValueChange={(value) => {
                            const v = value as BankProofFormValues["method"];
                            bankForm.setValue("method", v, { shouldValidate: true });
                            if (v === "cash") {
                              setProofFile(null);
                              bankForm.setValue("reference", "");
                              bankForm.setValue("proofName", "");
                              bankForm.setValue("bankName", "");
                            } else {
                              bankForm.setValue("cashReceivedBy", "");
                            }
                          }}
                        >
                          <SelectTrigger id="bank-method">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="mtn_momo">MTN MoMo</SelectItem>
                            <SelectItem value="airtel_money">Airtel Money</SelectItem>
                            <SelectItem value="cash">Cash</SelectItem>
                            <SelectItem value="bank_transfer">Bank transfer</SelectItem>
                          </SelectContent>
                        </Select>
                      </Field>
                    </div>

                    {bankMethod === "bank_transfer" && (
                      <Field label="Bank name" htmlFor="bank-name" error={bankForm.formState.errors.bankName?.message}>
                        <Input id="bank-name" {...bankForm.register("bankName")} />
                      </Field>
                    )}

                    {bankMethod === "cash" && (
                      <Field label="Received by" htmlFor="cash-received-by" error={bankForm.formState.errors.cashReceivedBy?.message} hint="Enter the name of the person you gave the cash to.">
                        <Input id="cash-received-by" placeholder="e.g. John Doe" {...bankForm.register("cashReceivedBy")} />
                      </Field>
                    )}

                    {bankMethod !== "cash" && (
                      <>
                        <Field label="Transfer reference" htmlFor="bank-ref" error={bankForm.formState.errors.reference?.message}>
                          <Input id="bank-ref" placeholder="e.g. BK-TRF-008821" {...bankForm.register("reference")} />
                        </Field>

                        <Field label="Proof of payment" htmlFor="bank-proof" error={bankForm.formState.errors.proofName?.message} hint="Upload a screenshot or PDF of the transfer confirmation.">
                          <div className="relative">
                            <Upload className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                            <Input
                              id="bank-proof"
                              type="file"
                              accept=".pdf,image/*"
                              className="pl-8 file:mr-2 file:border-0 file:bg-transparent file:text-xs"
                              onChange={(event) => {
                                const file = event.target.files?.[0] ?? null;
                                setProofFile(file);
                                bankForm.setValue("proofName", file?.name ?? "", { shouldValidate: true });
                              }}
                            />
                          </div>
                        </Field>
                      </>
                    )}

                    <div className="flex items-start gap-2 rounded-xl bg-warning-soft px-4 py-3 text-xs leading-5 text-warning-ink">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" />
                      {bankMethod === "cash"
                        ? "Cash payments are recorded as pending until a finance team member verifies them."
                        : "Payments are marked as pending and excluded from your balance until a finance team member verifies them."}
                    </div>

                    <Button type="submit" className="w-full" disabled={bankForm.formState.isSubmitting}>
                      <Landmark className="size-4" /> {bankMethod === "cash" ? "Submit cash payment" : "Submit proof for verification"}
                    </Button>
                  </form>
                )}
              </div>
            </SectionCard>
        </div>

        <div className="space-y-4 xl:col-span-5">
          <SectionCard title="Payment summary" description="What you are paying now">
            <div className="space-y-3 px-4 pb-4 sm:px-6 sm:pb-6">
              {invoice ? (
                <>
                  <div className="rounded-lg border border-border p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-medium">{invoice.number}</span>
                      <StatusBadge status={invoice.status} className="h-4 px-1.5 text-xs" />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {monthLabel(invoice.period)} Â· due {formatDate(invoice.dueDate)}
                    </p>
                    <div className="mt-3 space-y-1.5 border-t border-border pt-3">
                      {invoice.lineItems.map((line) => (
                        <div key={line.id} className="flex justify-between text-xs">
                          <span className="text-muted-foreground">{line.description}</span>
                          <span>{formatCurrency(line.amount)}</span>
                        </div>
                      ))}
                      <div className="flex justify-between border-t border-border pt-1.5 text-xs font-semibold">
                        <span>Balance due</span>
                        <span>{formatCurrency(balance)}</span>
                      </div>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" className="w-full" asChild>
                    <Link href={`/tenant/invoices/${invoice.id}`}>
                      View full invoice <ArrowRight className="size-3.5" />
                    </Link>
                  </Button>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">Select an invoice to continue.</p>
              )}
            </div>
          </SectionCard>

          <SectionCard title="Payment guidance" description="What to expect">
            <div className="space-y-3 px-5 pb-5 text-xs leading-relaxed text-muted-foreground">
              <div className="flex gap-2">
                <Smartphone className="mt-0.5 size-3.5 shrink-0" />
                <p>
                  <span className="font-medium text-foreground">Mobile money:</span> send the payment
                  from your phone, then report it here with the transaction reference. Genzura never
                  asks for your PIN, and your balance changes only after the finance team verifies it.
                </p>
              </div>
              <div className="flex gap-2">
                <Landmark className="mt-0.5 size-3.5 shrink-0" />
                <p>
                  <span className="font-medium text-foreground">Bank transfer:</span> upload proof and
                  the finance team will verify it. Your balance updates after verification.
                </p>
              </div>
              <div className="flex gap-2">
                <ReceiptText className="mt-0.5 size-3.5 shrink-0" />
                <p>
                  <span className="font-medium text-foreground">Receipts:</span> every confirmed
                  payment gets a receipt. Rental invoices and EBM fiscal invoices are separate.
                </p>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
