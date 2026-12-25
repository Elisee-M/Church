"use client";

import * as React from "react";
import { CalendarPlus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { generateMonthlyInvoices } from "@/lib/services";
import { useDatabase } from "@/hooks/use-database";
import { currentMonthKey, invoiceBalance } from "@/lib/mock-data/analytics";
import { formatCurrency, formatDate, monthLabel } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function defaultDueDate(period: string) {
  return `${period}-05`;
}

export function GenerateInvoicesDialog({ onClose }: { onClose: () => void }) {
  const db = useDatabase();
  const [period, setPeriod] = React.useState(currentMonthKey());
  const [dueDate, setDueDate] = React.useState(() => defaultDueDate(currentMonthKey()));
  const [tenantId, setTenantId] = React.useState("all");
  const [submitting, setSubmitting] = React.useState(false);
  const maxDueDate = period ? `${period}-28` : undefined;

  const activeAgreements = db.agreements.filter(
    (agreement) =>
      (agreement.status === "active" || agreement.status === "expiring") &&
      (tenantId === "all" || agreement.tenantId === tenantId),
  );
  const alreadyInvoiced = activeAgreements.filter((agreement) =>
    db.invoices.some(
      (invoice) => invoice.agreementId === agreement.id && invoice.period === period,
    ),
  ).length;
  const pending = activeAgreements.length - alreadyInvoiced;
  const projected = activeAgreements.reduce((sum, agreement) => {
    const already = db.invoices.some(
      (invoice) => invoice.agreementId === agreement.id && invoice.period === period,
    );
    if (already) return sum;
    return sum + agreement.lineItems.reduce((lineSum, line) => lineSum + line.monthlyRent, 0);
  }, 0);
  const openBalances = db.invoices.filter(
    (invoice) =>
      invoice.status !== "draft" &&
      invoice.status !== "cancelled" &&
      invoiceBalance(invoice) > 0,
  ).length;

  const submit = async () => {
    if (!period) {
      toast.error("Select the billing month.");
      return;
    }
    if (!dueDate || !maxDueDate || dueDate < `${period}-01` || dueDate > maxDueDate) {
      toast.error("Choose a due date between the 1st and 28th so it exists in every month.");
      return;
    }
    setSubmitting(true);
    try {
      const generated = await generateMonthlyInvoices(
        period,
        tenantId === "all" ? undefined : tenantId,
        dueDate,
      );
      if (generated === 0) {
        toast.message("No new invoices generated", {
          description: `Every active agreement already has an invoice for ${monthLabel(period)}.`,
        });
      } else {
        toast.success(`${generated} invoices generated`, {
          description: `${monthLabel(period)} rent invoices are due on ${formatDate(dueDate)}.`,
        });
      }
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not generate invoices.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-primary dark:text-foreground">
              <CalendarPlus className="size-4" />
            </span>
            <div>
              <DialogTitle>Generate monthly invoices</DialogTitle>
              <DialogDescription>
                One invoice per active agreement, combining every rented space.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="invoice-tenant">Generate for</Label>
            <Select value={tenantId} onValueChange={setTenantId}>
              <SelectTrigger id="invoice-tenant">
                <SelectValue placeholder="All tenants" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All tenants (bulk)</SelectItem>
                {db.tenants
                  .slice()
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((tenant) => (
                    <SelectItem key={tenant.id} value={tenant.id}>
                      {tenant.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Choose a single tenant to generate only their invoice, or keep bulk mode for every
              active agreement.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="invoice-period">Billing month</Label>
              <Input
                id="invoice-period"
                type="month"
                value={period}
                onChange={(event) => {
                  const next = event.target.value;
                  setPeriod(next);
                  setDueDate(next ? defaultDueDate(next) : "");
                }}
              />
              <p className="text-xs text-muted-foreground">
                Existing invoices for the same agreement and month are never duplicated.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="invoice-due-date">Due date</Label>
              <Input
                id="invoice-due-date"
                type="date"
                min={period ? `${period}-01` : undefined}
                max={maxDueDate}
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Rent must be paid by this date. Days 1–28 are supported so the date exists in
                every month, including February.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-background p-3">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Active agreements
              </p>
              <p className="mt-1 font-display text-xl font-semibold">{activeAgreements.length}</p>
            </div>
            <div className="rounded-xl bg-background p-3">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Invoices to create
              </p>
              <p className="mt-1 font-display text-xl font-semibold">{pending}</p>
            </div>
          </div>

          <div className="rounded-lg border border-border p-3.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium">Projected rent</p>
              <Badge variant="navy">{monthLabel(period)}</Badge>
            </div>
            <p className="mt-1 break-words font-display text-[18px] font-semibold sm:text-[22px]">
              {formatCurrency(projected)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {alreadyInvoiced} agreement{alreadyInvoiced === 1 ? "" : "s"} already invoiced for this
              month · {openBalances} invoices currently carry a balance.
            </p>
          </div>

          <div className="rounded-lg bg-primary-soft/60 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
            Invoices are generated for each active agreement. Generating an invoice does
            not create an EBM fiscal document — the accountant records that reference separately.
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={submitting || pending === 0}>
            {submitting && <Loader2 className="size-4 animate-spin" />}
            Generate {pending > 0 ? `${pending} invoices` : "invoices"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
