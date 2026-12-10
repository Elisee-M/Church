import Link from "next/link";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function OverdueAlert({
  count,
  amount,
  oldestDueDate,
  href,
  actionLabel = "See details",
  title,
}: {
  count: number;
  amount: number;
  oldestDueDate?: string;
  href: string;
  actionLabel?: string;
  title?: string;
}) {
  if (count === 0 || amount <= 0) return null;

  return (
    <div
      role="alert"
      className="mb-6 flex flex-col gap-4 rounded-card bg-danger-soft p-4 sm:flex-row sm:items-center sm:gap-6"
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-pill bg-destructive/10 text-destructive">
        <AlertTriangle className="size-5" />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-danger-ink">
          {title ?? `${count} invoice${count === 1 ? "" : "s"} past due`}
        </p>
        <p className="mt-1 text-sm text-danger-ink">
          <span className="font-semibold">{formatCurrency(amount)}</span> has not been cleared
          {oldestDueDate ? ` · oldest due ${formatDate(oldestDueDate)}` : ""}.
        </p>
      </div>

      <Button
        asChild
        variant="outline"
        size="sm"
        className="shrink-0 border-danger-ink/20 bg-background text-danger-ink hover:bg-danger-soft"
      >
        <Link href={href}>
          {actionLabel}
          <ArrowRight className="size-4" />
        </Link>
      </Button>
    </div>
  );
}
