"use client";

import * as React from "react";
import {
  FileText,
  Handshake,
  ReceiptText,
  Settings2,
  ShieldCheck,
  TrendingDown,
  Users,
} from "lucide-react";
import type { Activity, ActivityType } from "@/types";

import { formatDateTime } from "@/lib/utils";
import { useDatabase, usePageReady } from "@/hooks/use-database";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { LoadingPanel } from "@/components/shared/states";
import { DataTable, type DataTableColumn } from "@/components/tables/data-table";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const TYPE_LABELS: Record<ActivityType, string> = {
  payment: "Payment",
  invoice: "Invoice",
  tenant: "Tenant",
  agreement: "Agreement",
  expense: "Expense",
  system: "System",
};

const TYPE_ICONS: Record<ActivityType, typeof ShieldCheck> = {
  payment: ReceiptText,
  invoice: FileText,
  tenant: Users,
  agreement: Handshake,
  expense: TrendingDown,
  system: Settings2,
};

export function ActivityWorkspace() {
  const db = useDatabase();
  const ready = usePageReady();
  const [typeFilter, setTypeFilter] = React.useState("all");

  const activities = React.useMemo(
    () =>
      [...db.activities].sort((a, b) => b.date.localeCompare(a.date)),
    [db.activities],
  );
  const filtered = activities.filter(
    (activity) => typeFilter === "all" || activity.type === typeFilter,
  );

  const columns: DataTableColumn<Activity>[] = [
    {
      id: "activity",
      header: "Activity",
      sortValue: (activity) => activity.title,
      cell: (activity) => {
        const Icon = TYPE_ICONS[activity.type] ?? ShieldCheck;
        return (
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent text-primary dark:bg-white/[0.06] dark:text-foreground">
              <Icon className="size-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11.5px] font-medium">{activity.title}</p>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted-foreground">
                {activity.description}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      id: "type",
      header: "Type",
      sortValue: (activity) => activity.type,
      cell: (activity) => <Badge variant="neutral">{TYPE_LABELS[activity.type]}</Badge>,
    },
    {
      id: "actor",
      header: "Actor",
      sortValue: (activity) => activity.actor,
      cell: (activity) => (
        <span className="text-[10.5px] text-muted-foreground">{activity.actor || "System"}</span>
      ),
    },
    {
      id: "date",
      header: "When",
      sortValue: (activity) => activity.date,
      cell: (activity) => (
        <span className="text-[10.5px] text-muted-foreground">
          {activity.date ? formatDateTime(activity.date) : "—"}
        </span>
      ),
    },
  ];

  if (!ready) {
    return (
      <>
        <PageHeader title="Activity log" description="Loading organization activity…" />
        <LoadingPanel />
      </>
    );
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Activity log"
        description="A read-only trail of important actions in this organization."
        badge={<Badge variant="navy">Workspace scoped</Badge>}
      />

      <SectionCard
        title="Recent activity"
        description={`${activities.length} recorded action${activities.length === 1 ? "" : "s"} in this workspace`}
        action={<ShieldCheck className="size-4 text-muted-foreground" />}
      >
        <div className="p-4">
          <DataTable
            data={filtered}
            columns={columns}
            getRowId={(activity) => activity.id}
            getSearchText={(activity) =>
              `${activity.title} ${activity.description} ${activity.actor} ${TYPE_LABELS[activity.type]}`
            }
            searchPlaceholder="Search activity by action, actor or details…"
            initialSort={{ id: "date", direction: "desc" }}
            initialPageSize={15}
            pageSizeOptions={[15, 30, 50]}
            emptyTitle="No activity recorded yet"
            emptyDescription="Changes to properties, tenants, invoices and payments will appear here."
            toolbar={
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger size="sm" className="h-8.5 w-[160px] bg-background text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All activity</SelectItem>
                  {(Object.keys(TYPE_LABELS) as ActivityType[]).map((type) => (
                    <SelectItem key={type} value={type}>
                      {TYPE_LABELS[type]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />
        </div>
      </SectionCard>

      <p className="mt-3 text-[10.5px] text-muted-foreground">
        Only audited actions for the active organization are shown. Activity cannot be edited or
        deleted from this page.
      </p>
    </div>
  );
}
