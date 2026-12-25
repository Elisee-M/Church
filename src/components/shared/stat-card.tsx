import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

type StatTone = "default" | "success" | "warning" | "danger" | "info" | "navy";

export function StatCard({
  label,
  value,
  hint,
  trend,
  trendLabel,
  className,
  loading,
  emphasis = false,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: LucideIcon;
  trend?: number;
  trendLabel?: string;
  tone?: StatTone;
  className?: string;
  loading?: boolean;
  emphasis?: boolean;
}) {
  const positive = (trend ?? 0) >= 0;
  const detail = hint ?? trendLabel;

  return (
    <Card
      className={cn(
        "relative overflow-hidden p-4 sm:p-6",
        emphasis ? "bg-primary-gradient text-white" : "bg-surface",
        className,
      )}
    >
      <p
        className={cn(
          "text-xs font-medium sm:text-[13px]",
          emphasis ? "text-white/80" : "text-muted-foreground",
        )}
      >
        {label}
      </p>

      {loading ? (
        <div
          className={cn(
            "mt-3 h-8 w-32 animate-pulse rounded-lg",
            emphasis ? "bg-white/20" : "bg-muted",
          )}
        />
      ) : (
        <p className="mt-3 break-words font-display text-[19px] font-semibold leading-tight tracking-[-0.03em] sm:text-[30px] sm:leading-none md:text-[32px]">
          {value}
        </p>
      )}

      <div
        className={cn(
          "mt-3 flex min-h-4 flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:mt-4 sm:text-xs",
          emphasis ? "text-white/80" : "text-muted-foreground",
        )}
      >
        {typeof trend === "number" && (
          <span className="inline-flex items-center gap-1 font-medium">
            {positive ? (
              <ArrowUpRight className="size-3.5" />
            ) : (
              <ArrowDownRight className="size-3.5" />
            )}
            {Math.abs(trend).toFixed(1)}%
          </span>
        )}
        {detail && <span>{detail}</span>}
      </div>
    </Card>
  );
}
