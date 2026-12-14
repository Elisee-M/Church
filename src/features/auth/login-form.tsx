"use client";

import * as React from "react";
import { toast } from "sonner";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, Loader2, LockKeyhole, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTranslation } from "@/lib/providers/locale-provider";
import { createClient } from "@/lib/supabase/client";
import { getUserMemberships, ROLE_HOME } from "@/lib/auth/roles";
import { readActiveOrgCookie, writeActiveOrgCookie } from "@/lib/organizations/cookie";
import { clearCachedDatabases } from "@/lib/services/database-cache";

const loginSchema = z.object({
  email: z.string().min(1, "Enter your email").email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
  remember: z.boolean().optional(),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useTranslation();
  const [showPassword, setShowPassword] = React.useState(false);

  React.useEffect(() => {
    // Never let a previous session's cached workspace survive a new sign-in.
    clearCachedDatabases();
    const err = searchParams.get("error");
    if (err === "no_role") {
      toast.error("No role assigned", {
        description: "Your account does not have an assigned role yet. Contact an administrator.",
      });
    } else if (err === "auth_callback") {
      toast.error("Authentication failed", {
        description: "The sign-in or recovery link is invalid or expired. Please try again.",
      });
    }
  }, [searchParams]);

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", remember: true },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
        toast.error("Supabase is not configured", {
          description: "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.",
        });
        return;
      }
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: values.email,
        password: values.password,
      });
      if (error) {
        toast.error("Sign in failed", { description: error.message });
        return;
      }
      const memberships = data.user ? await getUserMemberships(supabase, data.user.id) : [];
      if (!memberships.length) {
        toast.message("Create your organization", {
          description: "Your account is not part of an organization yet. Set up your workspace to continue.",
        });
        router.replace("/onboarding");
        router.refresh();
        return;
      }

      const preferred = readActiveOrgCookie();
      const active =
        memberships.find((membership) => membership.organizationId === preferred) ?? memberships[0];
      writeActiveOrgCookie(active.organizationId);

      const next = searchParams.get("next");
      toast.success("Welcome to Genzura");
      router.replace(next && next.startsWith("/") ? next : ROLE_HOME[active.role]);
      router.refresh();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Unable to sign in.";
      toast.error("Sign in failed", { description: message });
    }
  });

  return (
    <div className="w-full">
      <div className="rounded-card bg-surface p-6 md:p-8">
        <h1 className="font-display text-[32px] font-bold leading-tight tracking-[-0.03em]">
          {t("auth.welcomeBack")}
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {t("auth.signInSubtitle")}
        </p>

        <form onSubmit={onSubmit} className="mt-8 space-y-5" noValidate>
          <div className="space-y-2">
            <Label htmlFor="email">{t("auth.email")}</Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                className="pl-12"
                aria-invalid={Boolean(form.formState.errors.email)}
                {...form.register("email")}
              />
            </div>
            {form.formState.errors.email && (
              <p className="text-sm text-destructive">{form.formState.errors.email.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="password">{t("auth.password")}</Label>
              <Link
                href="/forgot-password"
                className="text-sm font-medium text-primary hover:underline"
              >
                {t("auth.forgot")}
              </Link>
            </div>
            <div className="relative">
              <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                className="pl-12 pr-12"
                aria-invalid={Boolean(form.formState.errors.password)}
                {...form.register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground transition hover:text-foreground"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {form.formState.errors.password && (
              <p className="text-sm text-destructive">{form.formState.errors.password.message}</p>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              className="size-4 rounded border-input accent-primary"
              {...form.register("remember")}
            />
            {t("auth.remember")}
          </label>

          <Button type="submit" size="lg" className="w-full" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" /> {t("auth.signingIn")}
              </>
            ) : (
              t("auth.signIn")
            )}
          </Button>

          <Button asChild variant="outline" size="lg" className="w-full">
            <Link href="/register">Register</Link>
          </Button>
        </form>
      </div>

      <p className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <LockKeyhole className="size-4" />
        {t("auth.secureAccess")} · © {new Date().getFullYear()} Genzura
      </p>
    </div>
  );
}
