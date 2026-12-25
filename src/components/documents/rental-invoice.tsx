"use client";

import { FileText } from "lucide-react";
import type { Invoice, InvoiceLine, Tenant } from "@/types";
import { INVOICE_STATUS_LABELS } from "@/lib/constants";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useDatabase } from "@/hooks/use-database";
import { Logo } from "@/components/layout/logo";
import { cn } from "@/lib/utils";

function lineQuantity(line: InvoiceLine) {
  return line.quantity && line.quantity > 0 ? line.quantity : 1;
}

function lineUnitPrice(line: InvoiceLine) {
  return line.unitPrice ?? line.amount;
}

function lineTotal(line: InvoiceLine) {
  return lineQuantity(line) * lineUnitPrice(line);
}

function formatQuantity(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0$/, "");
}

/** DD/MM/YYYY, as used on the invoice customer block. */
function formatDayMonthYear(value: string) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "—";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${date.getFullYear()}`;
}

export function RentalInvoiceDocument({
  invoice,
  tenant,
  className,
}: {
  invoice: Invoice;
  tenant?: Tenant;
  className?: string;
}) {
  const db = useDatabase();
  const organization = db.settings.organization;
  const balance = Math.max(invoice.amount - invoice.amountPaid, 0);
  const preparedBy =
    db.users.find((user) => user.id === invoice.createdBy)?.name ?? "Staff";
  const penalty = invoice.penaltyAmount ?? 0;
  const linesTotal = invoice.lineItems.reduce((sum, line) => sum + lineTotal(line), 0);
  const grandTotal = invoice.lineItems.length ? linesTotal + penalty : invoice.amount;
  const address = [organization.address, organization.city].filter(Boolean).join(", ");
  const statusLabel = INVOICE_STATUS_LABELS[invoice.status] ?? invoice.status;

  return (
    <div
      className={cn(
        "mx-auto w-full max-w-[210mm] bg-white p-4 text-[#111111] sm:p-10",
        className,
      )}
    >
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0">
          {organization.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={organization.logoUrl}
              alt={organization.name || "Organization"}
              className="h-9 w-auto max-w-40 object-contain"
            />
          ) : (
            <Logo className="h-8" />
          )}
          <h1 className="mt-3 text-xl font-bold tracking-[-0.02em] sm:text-2xl">
            {organization.name || "Organization"}
          </h1>
          {organization.tin && (
            <p className="mt-1 text-xs text-slate-500">TIN: {organization.tin}</p>
          )}
          {address && <p className="text-xs text-slate-500">{address}</p>}
          {organization.phone && (
            <p className="text-xs text-slate-500">Tel: {organization.phone}</p>
          )}
        </div>

        <div className="text-left sm:min-w-52 sm:text-right">
          <p className="text-lg font-bold uppercase tracking-[0.08em] sm:text-xl">
            Rental invoice
          </p>
          <p className="mt-2 text-sm font-semibold">{invoice.number}</p>
          <p className="mt-1 text-xs text-slate-500">{formatDate(invoice.issueDate)}</p>
          <p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-slate-400">
            {statusLabel}
          </p>
        </div>
      </header>

      <hr className="my-6 border-slate-200" />

      {/* Customer block */}
      <section className="grid gap-6 sm:grid-cols-2">
        <div>
          <p className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
            Prepared for
          </p>
          <p className="mt-2 text-sm font-semibold">{tenant?.name ?? "Customer"}</p>
          {tenant?.phone && <p className="text-xs text-slate-500">{tenant.phone}</p>}
          {tenant?.email && <p className="text-xs text-slate-500">{tenant.email}</p>}
        </div>

        <dl className="space-y-2 text-xs sm:text-right">
          <div className="flex items-baseline justify-between gap-4 sm:justify-end">
            <dt className="text-slate-500">Valid until</dt>
            <dd className="font-medium">{formatDayMonthYear(invoice.dueDate)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 sm:justify-end">
            <dt className="text-slate-500">Prepared by</dt>
            <dd className="font-medium">{preparedBy}</dd>
          </div>
        </dl>
      </section>

      <hr className="my-6 border-slate-200" />

      {/* Items */}
      <div className="overflow-x-auto thin-scrollbar print:overflow-visible">
        <table className="w-full min-w-[520px] table-fixed border-collapse text-[11px] print:min-w-full sm:text-xs">
        <thead>
          <tr className="border-b border-slate-200 text-[9px] uppercase tracking-[0.12em] text-slate-400 sm:text-[10px]">
            <th className="w-[40%] py-2 text-left font-medium">Item</th>
            <th className="w-[10%] py-2 text-right font-medium">Qty</th>
            <th className="w-[15%] py-2 pl-2 text-left font-medium">Unit</th>
            <th className="w-[17%] py-2 text-right font-medium">Price</th>
            <th className="w-[18%] py-2 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody>
          {invoice.lineItems.map((line) => (
            <tr key={line.id} className="border-b border-slate-100 align-top">
              <td className="py-3 pr-3 font-medium">{line.description}</td>
              <td className="py-3 text-right">{formatQuantity(lineQuantity(line))}</td>
              <td className="py-3 pl-2 text-slate-500">{line.unit ?? "month"}</td>
              <td className="py-3 text-right">{formatCurrency(lineUnitPrice(line))}</td>
              <td className="py-3 text-right font-medium">{formatCurrency(lineTotal(line))}</td>
            </tr>
          ))}
          {invoice.lineItems.length === 0 && (
            <tr className="border-b border-slate-100">
              <td className="py-3 text-slate-500" colSpan={5}>
                No line items on this invoice.
              </td>
            </tr>
          )}
        </tbody>
        </table>
      </div>

      {/* Totals */}
      <div className="mt-6 flex justify-end">
        <div className="w-full max-w-[280px] space-y-2 text-xs">
          {penalty > 0 && (
            <div className="flex items-center justify-between gap-4 text-slate-500">
              <span>Penalty</span>
              <span>{formatCurrency(penalty)}</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-3 text-sm font-semibold">
            <span>Total</span>
            <span>{formatCurrency(grandTotal)}</span>
          </div>
          <div className="flex items-center justify-between gap-4 text-slate-500">
            <span>Paid to date</span>
            <span>{formatCurrency(invoice.amountPaid)}</span>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-2 text-sm font-semibold">
            <span>Balance due</span>
            <span>{formatCurrency(balance)}</span>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="mt-10 flex flex-wrap items-start justify-between gap-3 border-t border-slate-200 pt-4 text-[10px] leading-5 text-slate-400">
        <div className="max-w-md">
          {db.settings.invoices.footerNote && <p>{db.settings.invoices.footerNote}</p>}
          <p>
            Generated with Genzura · Provided by {organization.name || "the organization"}. This
            rental invoice is not an EBM fiscal invoice.
          </p>
        </div>
        <p className="flex items-center gap-1">
          <FileText className="size-3" /> {invoice.number}
        </p>
      </footer>
    </div>
  );
}
