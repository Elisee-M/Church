"use client";

import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import type { AppRole } from "@/lib/auth/roles";

import { findActiveItemForMembership } from "@/lib/navigation";
import { useTranslation } from "@/lib/providers/locale-provider";
import { Button } from "@/components/ui/button";

import { NotificationsMenu } from "./notifications-menu";
import { OrganizationSwitcher } from "./organization-switcher";
import { UserMenu } from "./user-menu";

export function Topbar({
  membershipRole,
  onMenu,
}: {
  membershipRole: AppRole;
  onMenu: () => void;
}) {
  const pathname = usePathname();
  const { t } = useTranslation();
  const active = findActiveItemForMembership(pathname, membershipRole);
  const roleLabel =
    membershipRole === "accountant"
      ? t("roles.accountantPortal")
      : membershipRole === "tenant"
        ? t("roles.tenantPortal")
        : membershipRole === "property_manager"
          ? t("roles.propertyManager")
          : membershipRole === "viewer"
            ? t("roles.viewer")
            : membershipRole === "superadmin"
              ? t("roles.superadmin")
              : t("roles.adminPortal");

  return (
    <header className="sticky top-0 z-30 bg-background">
      <div className="flex h-16 items-center gap-3 px-4 md:px-6 lg:px-8">
        <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={onMenu}>
          <Menu className="size-5" />
          <span className="sr-only">Open navigation</span>
        </Button>

        <div className="min-w-0 flex-1">
          <p className="hidden text-[11px] font-medium text-muted-foreground sm:block">
            {roleLabel}
          </p>
          <h1 className="truncate font-display text-xl font-semibold tracking-[-0.02em]">
            {active ? t(active.titleKey) : roleLabel}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <OrganizationSwitcher />
          <NotificationsMenu />
          <UserMenu membershipRole={membershipRole} />
        </div>
      </div>
    </header>
  );
}
