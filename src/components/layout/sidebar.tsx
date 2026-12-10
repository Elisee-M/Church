"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsLeft, ChevronsRight } from "lucide-react";
import type { Role } from "@/types";
import type { AppRole } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";

import { navForMembership } from "@/lib/navigation";
import { useTranslation } from "@/lib/providers/locale-provider";
import { useDatabase } from "@/hooks/use-database";
import { useCurrentTenantId } from "@/hooks/use-current-tenant";
import { invoiceBalance } from "@/lib/mock-data/analytics";
import { Logo } from "./logo";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

type SidebarProps = {
  role: Role;
  membershipRole: AppRole;
  collapsed: boolean;
  mobile?: boolean;
  onToggle?: () => void;
  onNavigate?: () => void;
};

export function Sidebar({
  role,
  membershipRole,
  collapsed,
  mobile,
  onToggle,
  onNavigate,
}: SidebarProps) {
  const pathname = usePathname();
  const db = useDatabase();
  const { t } = useTranslation();
  const groups = navForMembership(membershipRole);

  const currentTenantId = useCurrentTenantId();
  const badgeCounts = {
    overdueInvoices: db.invoices.filter(
      (invoice) =>
        (role === "tenant" ? invoice.tenantId === currentTenantId : true) &&
        invoice.status === "overdue" &&
        invoiceBalance(invoice) > 0,
    ).length,
    pendingVerifications: db.payments.filter((payment) => payment.verification === "pending").length,
    tenantInvoices: db.invoices.filter(
      (invoice) =>
        invoice.tenantId === currentTenantId &&
        invoiceBalance(invoice) > 0,
    ).length,
  };

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div
        className={cn(
          "flex h-16 shrink-0 items-center",
          collapsed && !mobile ? "justify-center px-3" : "px-6",
        )}
      >
        <Link
          href={`/${role}/dashboard`}
          onClick={onNavigate}
          className="flex min-w-0 items-center"
          aria-label="Genzura home"
        >
          <Logo variant={collapsed && !mobile ? "compact" : "full"} className={cn(collapsed && !mobile ? "h-8" : "h-10")} />
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto px-4 py-6 thin-scrollbar">
        {groups.map((group, groupIndex) => (
          <div key={group.labelKey} className={cn(groupIndex > 0 && "mt-6")}>
            {!collapsed || mobile ? (
              <p className="mb-2 px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-sidebar-muted">
                {t(group.labelKey)}
              </p>
            ) : (
              groupIndex > 0 && <div className="mx-auto mb-4 h-px w-6 bg-sidebar-border" />
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const badge = item.badge ? badgeCounts[item.badge] : 0;
                const content = (
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    className={cn(
                      "group relative flex min-h-11 items-center gap-3 rounded-pill text-sm font-medium transition-colors",
                      collapsed && !mobile ? "justify-center px-0" : "px-4",
                      active
                        ? "bg-primary-soft text-accent-foreground"
                        : "text-sidebar-muted hover:bg-surface hover:text-sidebar-foreground",
                    )}
                  >
                    <item.icon
                      className={cn(
                        "size-[18px] shrink-0",
                        active
                          ? "text-accent-foreground"
                          : "text-sidebar-muted group-hover:text-sidebar-foreground",
                      )}
                      strokeWidth={1.9}
                    />
                    {(!collapsed || mobile) && (
                      <>
                        <span className="flex-1 truncate">{t(item.titleKey)}</span>
                        {badge > 0 && (
                          <span
                            className={cn(
                              "flex h-5 min-w-5 items-center justify-center rounded-pill px-2 text-[11px] font-semibold",
                              active
                                ? "bg-primary text-primary-foreground"
                                : "bg-primary-soft text-accent-foreground",
                            )}
                          >
                            {badge}
                          </span>
                        )}
                      </>
                    )}
                    {collapsed && !mobile && badge > 0 && (
                      <span className="absolute right-3 top-2 size-1.5 rounded-full bg-primary ring-2 ring-sidebar" />
                    )}
                  </Link>
                );

                return (
                  <li key={item.href}>
                    {collapsed && !mobile ? (
                      <Tooltip>
                        <TooltipTrigger asChild>{content}</TooltipTrigger>
                        <TooltipContent side="right">{t(item.titleKey)}</TooltipContent>
                      </Tooltip>
                    ) : (
                      content
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 p-4">
        {!mobile && onToggle && (
          <button
            onClick={onToggle}
            className={cn(
              "flex h-11 w-full items-center gap-2 rounded-pill px-4 text-sm font-medium text-sidebar-muted transition-colors hover:bg-surface hover:text-sidebar-foreground",
              collapsed && "justify-center px-0",
            )}
          >
            {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
            {!collapsed && <span>Collapse sidebar</span>}
            <span className="sr-only">Toggle sidebar</span>
          </button>
        )}
      </div>
    </div>
  );
}
