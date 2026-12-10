"use client";

import * as React from "react";
import type { Role } from "@/types";
import type { AppRole } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

const STORAGE_KEY = "genzura-sidebar-collapsed";

export function PortalShell({
  role,
  membershipRole,
  children,
}: {
  role: Role;
  membershipRole?: AppRole;
  children: React.ReactNode;
}) {
  const resolvedRole = membershipRole ?? role;
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    // Hydration-safe read: localStorage is only available after mount.
    const stored = window.localStorage.getItem(STORAGE_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (stored === "true") setCollapsed(true);
  }, []);

  const toggle = () => {
    setCollapsed((value) => {
      const next = !value;
      window.localStorage.setItem(STORAGE_KEY, String(next));
      return next;
    });
  };

  return (
    <div className="min-h-dvh bg-background">
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden transition-[width] duration-200 lg:block",
          collapsed ? "w-20" : "w-64",
        )}
      >
        <Sidebar role={role} membershipRole={resolvedRole} collapsed={collapsed} onToggle={toggle} />
      </aside>

      <div
        className={cn(
          "flex min-h-dvh flex-col transition-[padding] duration-200",
          collapsed ? "lg:pl-20" : "lg:pl-64",
        )}
      >
        <Topbar membershipRole={resolvedRole} onMenu={() => setMobileOpen(true)} />
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 md:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
        <footer className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center justify-between gap-2 px-4 pb-6 pt-2 text-xs text-muted-foreground md:px-6 lg:px-8">
          <span>Genzura — Property Management Made Simple.</span>
          <span>Secure, role-based property and rental management</span>
        </footer>
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="p-0">
          <SheetTitle className="sr-only">Genzura navigation</SheetTitle>
          <Sidebar
            role={role}
            membershipRole={resolvedRole}
            collapsed={false}
            mobile
            onNavigate={() => setMobileOpen(false)}
          />
        </SheetContent>
      </Sheet>
    </div>
  );
}
