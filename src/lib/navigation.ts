import {
  BarChart3,
  Building2,
  CreditCard,
  FileBadge,
  FileText,
  FolderOpen,
  GitCompareArrows,
  Home,
  LayoutDashboard,
  ReceiptText,
  ScrollText,
  Settings,
  ShieldCheck,
  TrendingDown,
  UserCog,
  UserPlus,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Role } from "@/types";
import type { AppRole } from "@/lib/auth/roles";

export type NavItem = {
  titleKey: string;
  href: string;
  icon: LucideIcon;
  badge?: "overdueInvoices" | "pendingVerifications" | "tenantInvoices";
};

export type NavGroup = {
  labelKey: string;
  items: NavItem[];
};

export const NAVIGATION: Record<Role, NavGroup[]> = {
  admin: [
    {
      labelKey: "nav.overview",
      items: [{ titleKey: "nav.dashboard", href: "/admin/dashboard", icon: LayoutDashboard }],
    },
    {
      labelKey: "nav.property",
      items: [
        { titleKey: "nav.properties", href: "/admin/properties", icon: Building2 },
        { titleKey: "nav.tenants", href: "/admin/tenants", icon: Users },
        { titleKey: "nav.agreements", href: "/admin/agreements", icon: ScrollText },
      ],
    },
    {
      labelKey: "nav.money",
      items: [
        { titleKey: "nav.invoices", href: "/admin/invoices", icon: ReceiptText },
        { titleKey: "nav.payments", href: "/admin/payments", icon: Wallet },
        { titleKey: "nav.expenses", href: "/admin/expenses", icon: TrendingDown },
      ],
    },
    {
      labelKey: "nav.insights",
      items: [{ titleKey: "nav.reports", href: "/admin/reports", icon: BarChart3 }],
    },
    {
      labelKey: "nav.system",
      items: [
        {
          titleKey: "nav.workspaceDocuments",
          href: "/admin/documents",
          icon: FolderOpen,
        },
        { titleKey: "nav.activity", href: "/admin/activity", icon: ShieldCheck },
        { titleKey: "nav.users", href: "/admin/users", icon: UserCog },
        { titleKey: "nav.settings", href: "/admin/settings", icon: Settings },
      ],
    },
  ],
  accountant: [
    {
      labelKey: "nav.overview",
      items: [{ titleKey: "nav.dashboard", href: "/accountant/dashboard", icon: LayoutDashboard }],
    },
    {
      labelKey: "nav.money",
      items: [
        { titleKey: "nav.invoices", href: "/accountant/invoices", icon: ReceiptText, badge: "overdueInvoices" },
        { titleKey: "nav.payments", href: "/accountant/payments", icon: Wallet },
        {
          titleKey: "nav.verification",
          href: "/accountant/verify",
          icon: ShieldCheck,
          badge: "pendingVerifications",
        },
        { titleKey: "nav.reconciliation", href: "/accountant/reconciliation", icon: GitCompareArrows },
        { titleKey: "nav.receipts", href: "/accountant/receipts", icon: FileBadge },
        { titleKey: "nav.expenses", href: "/accountant/expenses", icon: TrendingDown },
      ],
    },
    {
      labelKey: "nav.insights",
      items: [{ titleKey: "nav.reports", href: "/accountant/reports", icon: BarChart3 }],
    },
  ],
  tenant: [
    {
      labelKey: "nav.overview",
      items: [{ titleKey: "nav.dashboard", href: "/tenant/dashboard", icon: LayoutDashboard }],
    },
    {
      labelKey: "nav.management",
      items: [
        { titleKey: "nav.myRentals", href: "/tenant/rentals", icon: Home },
        {
          titleKey: "nav.myInvoices",
          href: "/tenant/invoices",
          icon: FileText,
          badge: "tenantInvoices",
        },
        { titleKey: "nav.makePayment", href: "/tenant/pay", icon: CreditCard },
        { titleKey: "nav.myPayments", href: "/tenant/payments", icon: Wallet },
        { titleKey: "nav.documents", href: "/tenant/documents", icon: FolderOpen },
      ],
    },
    {
      labelKey: "nav.account",
      items: [{ titleKey: "nav.profile", href: "/tenant/profile", icon: UserRound }],
    },
  ],
};

export function navForRole(role: Role) {
  return NAVIGATION[role];
}

const REGISTRATIONS_ITEM: NavItem = {
  titleKey: "nav.registrations",
  href: "/admin/registrations",
  icon: UserPlus,
};

const ADMIN_ONLY_PATHS = new Set([
  "/admin/users",
  "/admin/settings",
  "/admin/activity",
]);
const FINANCE_ONLY_PATHS = new Set(["/admin/expenses"]);

/**
 * Staff roles share the admin portal but not the same navigation. Property
 * managers and viewers get the operational workspace; only administrators see
 * user management, audit and organization settings, and only finance roles see
 * expense management.
 */
export function navForMembership(role: AppRole): NavGroup[] {
  if (role === "tenant") return NAVIGATION.tenant;
  if (role === "accountant") return NAVIGATION.accountant;
  if (role === "superadmin") {
    return NAVIGATION.admin.map((group) =>
      group.labelKey === "nav.system"
        ? { ...group, items: [...group.items, REGISTRATIONS_ITEM] }
        : group,
    );
  }
  if (role === "admin") return NAVIGATION.admin;

  return NAVIGATION.admin
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => !ADMIN_ONLY_PATHS.has(item.href) && !FINANCE_ONLY_PATHS.has(item.href),
      ),
    }))
    .filter((group) => group.items.length > 0);
}

export function findActiveItemForMembership(
  pathname: string,
  role: AppRole,
): NavItem | undefined {
  const items = navForMembership(role).flatMap((group) => group.items);
  return items
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

export function findActiveItem(pathname: string, role: Role): NavItem | undefined {
  const items = NAVIGATION[role].flatMap((group) => group.items);
  return items
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
}
