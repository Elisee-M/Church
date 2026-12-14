"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreditCard, FileText, Home, ReceiptText } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { NotificationsMenu } from "./notifications-menu";
import { OrganizationSwitcher } from "./organization-switcher";
import { UserMenu } from "./user-menu";

const NAV: Array<{
  label: string;
  href: string;
  icon: LucideIcon;
  match: (pathname: string) => boolean;
}> = [
  {
    label: "Home",
    href: "/tenant/dashboard",
    icon: Home,
    match: (pathname) => pathname === "/tenant/dashboard",
  },
  {
    label: "Invoices",
    href: "/tenant/invoices",
    icon: FileText,
    match: (pathname) => pathname.startsWith("/tenant/invoices"),
  },
  {
    label: "Pay",
    href: "/tenant/pay",
    icon: CreditCard,
    match: (pathname) => pathname === "/tenant/pay",
  },
  {
    label: "Receipts",
    href: "/tenant/payments",
    icon: ReceiptText,
    match: (pathname) => pathname.startsWith("/tenant/payments"),
  },
];

function TenantNav({ className, onNavigate }: { className?: string; onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <nav className={cn("flex items-center gap-1", className)}>
      {NAV.map((item) => {
        const active = item.match(pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex min-h-11 items-center gap-2 rounded-pill px-4 text-sm font-medium transition-colors",
              active
                ? "bg-primary-soft text-accent-foreground"
                : "text-muted-foreground hover:bg-surface hover:text-foreground",
            )}
          >
            <item.icon className="size-4 shrink-0" strokeWidth={1.9} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function TenantShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-30 bg-background">
        <div className="mx-auto flex h-16 w-full max-w-[1280px] items-center gap-3 px-4 md:px-6 lg:px-8">
          <Link href="/tenant/dashboard" className="flex min-w-0 items-center" aria-label="Genzura home">
            <Logo className="h-9" />
          </Link>

          <div className="ml-4 hidden sm:block">
            <TenantNav />
          </div>

          <div className="ml-auto flex items-center gap-2">
            <div className="hidden sm:block">
              <OrganizationSwitcher />
            </div>
            <NotificationsMenu />
            <UserMenu membershipRole="tenant" />
          </div>
        </div>

        <div className="mx-auto w-full max-w-[1280px] px-4 pb-3 sm:hidden">
          <TenantNav className="justify-between gap-0" />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 md:px-6 lg:px-8 lg:py-8">
        {children}
      </main>

      <footer className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center justify-between gap-2 px-4 pb-6 pt-2 text-xs text-muted-foreground md:px-6 lg:px-8">
        <span>Genzura · Property Management Made Simple.</span>
        <span>Secure tenant access</span>
      </footer>
    </div>
  );
}
