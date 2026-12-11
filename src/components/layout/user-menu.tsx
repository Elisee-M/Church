"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Check,
  KeyRound,
  Languages,
  LogOut,
  Monitor,
  Moon,
  Settings,
  Sun,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { initials } from "@/lib/utils";
import type { AppRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/client";
import { clearActiveOrgCookie } from "@/lib/organizations/cookie";
import { resetDatabaseCache } from "@/lib/services/store";
import { useTranslation } from "@/lib/providers/locale-provider";
import { ChangePasswordDialog } from "@/features/auth/change-password-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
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

function currentRole(pathname: string): AppRole {
  if (pathname.startsWith("/accountant")) return "accountant";
  if (pathname.startsWith("/tenant")) return "tenant";
  return "admin";
}

const THEME_OPTIONS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

export function UserMenu({ membershipRole }: { membershipRole?: AppRole }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { locale, setLocale } = useTranslation();
  const role = membershipRole ?? currentRole(pathname);
  const [passwordOpen, setPasswordOpen] = React.useState(false);
  const user = { name: ROLE_LABEL[role] ?? "User", email: "", title: ROLE_LABEL[role] ?? "User" };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="flex h-11 items-center gap-2 rounded-pill bg-surface p-1 pr-3 transition-colors hover:bg-primary-soft">
            <Avatar className="size-8">
              <AvatarFallback className="text-xs">{initials(user.name)}</AvatarFallback>
            </Avatar>
            <span className="hidden max-w-[100px] truncate text-sm font-medium md:block">
              {user.name.split(" ")[0]}
            </span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="normal-case tracking-normal">
            <p className="text-[13px] font-semibold text-foreground">{user.name}</p>
            <p className="mt-1 truncate text-xs font-normal text-muted-foreground">
              {user.email || "Signed in"}
            </p>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {(role === "tenant" || role === "admin" || role === "superadmin") && (
            <DropdownMenuItem
              onClick={() => router.push(role === "tenant" ? "/tenant/profile" : "/admin/settings")}
            >
              {role === "tenant" ? <UserRound /> : <Settings />}
              {role === "tenant" ? "My profile" : "Settings"}
            </DropdownMenuItem>
          )}
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Sun className="size-4 text-muted-foreground" />
              Theme
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              {THEME_OPTIONS.map((option) => (
                <DropdownMenuItem key={option.value} onClick={() => setTheme(option.value)}>
                  <option.icon className="size-4" />
                  <span className="flex-1">{option.label}</span>
                  {theme === option.value && <Check className="size-4 text-primary" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Languages className="size-4 text-muted-foreground" />
              Language
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem onClick={() => setLocale("en")}>
                <span className="flex-1">English</span>
                {locale === "en" && <Check className="size-4 text-primary" />}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setLocale("rw")}>
                <span className="flex-1">Kinyarwanda</span>
                {locale === "rw" && <Check className="size-4 text-primary" />}
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          <DropdownMenuItem onClick={() => setPasswordOpen(true)}>
            <KeyRound />
            Change password
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={async () => {
              try {
                resetDatabaseCache();
                clearActiveOrgCookie();
                if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
                  const supabase = createClient();
                  await supabase.auth.signOut();
                }
                toast.message("Signed out");
                router.push("/login");
                router.refresh();
              } catch {
                router.push("/login");
              }
            }}
          >
            <LogOut />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ChangePasswordDialog open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </>
  );
}
