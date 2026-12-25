"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Building2, Check, ChevronsUpDown, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getUserMemberships, ROLE_HOME, type AppRole, type UserMembership } from "@/lib/auth/roles";
import { readActiveOrgCookie, writeActiveOrgCookie } from "@/lib/organizations/cookie";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const ROLE_LABEL: Record<AppRole, string> = {
  superadmin: "Superadmin",
  admin: "Administrator",
  accountant: "Accountant",
  property_manager: "Property Manager",
  viewer: "Viewer",
  tenant: "Tenant",
};

export function OrganizationSwitcher() {
  const router = useRouter();
  const [memberships, setMemberships] = React.useState<UserMembership[]>([]);
  const [activeId, setActiveId] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;

    async function load() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || cancelled) return;

      const rows = await getUserMemberships(supabase, user.id);
      if (cancelled) return;

      const preferred = readActiveOrgCookie();
      const active = rows.find((row) => row.organizationId === preferred) ?? rows[0] ?? null;

      setMemberships(rows);
      setActiveId(active?.organizationId ?? null);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const active = memberships.find((membership) => membership.organizationId === activeId) ?? null;

  function switchTo(membership: UserMembership) {
    if (membership.organizationId === activeId) return;
    writeActiveOrgCookie(membership.organizationId);
    // Full navigation so every cached query and role-scoped portal refreshes.
    window.location.assign(ROLE_HOME[membership.role]);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex h-9 max-w-[200px] items-center gap-1.5 rounded-pill bg-surface px-2.5 text-left text-sm font-medium transition-colors hover:bg-primary-soft sm:h-11 sm:gap-2 sm:px-4">
          <Building2 className="size-4 shrink-0 text-muted-foreground" />
          <span className="hidden truncate sm:block">{active?.organizationName ?? "Organization"}</span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(256px,calc(100vw-2rem))]">
        <DropdownMenuLabel className="normal-case tracking-normal">
          <p className="text-xs font-medium text-muted-foreground">Organizations</p>
        </DropdownMenuLabel>
        {memberships.length === 0 && (
          <p className="px-3 py-2 text-xs text-muted-foreground">No organizations yet.</p>
        )}
        {memberships.map((membership) => (
          <DropdownMenuItem
            key={membership.organizationId}
            onClick={() => switchTo(membership)}
            className="flex-col items-start gap-1"
          >
            <span className="flex w-full items-center gap-2">
              <Check
                className={cn(
                  "size-4 shrink-0",
                  membership.organizationId === activeId ? "opacity-100" : "opacity-0",
                )}
              />
              <span className="flex-1 truncate">
                {membership.organizationName ?? membership.organizationId}
              </span>
              <span className="rounded-pill bg-muted px-2 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {ROLE_LABEL[membership.role]}
              </span>
            </span>
          </DropdownMenuItem>
        ))}
        {memberships.some((membership) => membership.role === "superadmin") && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => router.push("/onboarding")}>
              <Plus className="size-4" />
              Create organization
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
