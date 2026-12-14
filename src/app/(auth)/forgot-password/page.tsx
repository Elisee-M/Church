"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTranslation } from "@/lib/providers/locale-provider";
import { createClient } from "@/lib/supabase/client";

const schema = z.object({
  email: z.string().min(1, "Enter your email").email("Enter a valid email address"),
});

export default function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [sent, setSent] = React.useState(false);
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: "" },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
        toast.error("Supabase is not configured", {
          description: "Set Supabase environment variables before requesting a password reset.",
        });
        return;
      }
      const supabase = createClient();
      const origin = window.location.origin;
      const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
        redirectTo: `${origin}/auth/callback?next=/auth/reset-password`,
      });
      if (error) {
        toast.error("Could not send reset email", { description: error.message });
        return;
      }
      setSent(true);
    } catch (e) {
      toast.error("Could not send reset email", {
        description: e instanceof Error ? e.message : "Please try again.",
      });
    }
  });

  return (
    <div className="w-full">
      <div className="rounded-card bg-surface p-6 md:p-8">
        {sent ? (
          <div className="py-4 text-center">
            <h1 className="font-display text-[32px] font-bold tracking-[-0.03em]">
              Check your inbox
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              If an account exists for that email, a password reset link has been sent.
            </p>
            <Button asChild variant="outline" className="mt-6 w-full">
              <Link href="/login">
                <ArrowLeft className="size-4" /> {t("auth.backToSignIn")}
              </Link>
            </Button>
          </div>
        ) : (
          <>
            <h1 className="font-display text-[32px] font-bold leading-tight tracking-[-0.03em]">
              {t("auth.forgotTitle")}
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {t("auth.forgotSubtitle")}
            </p>
            <form onSubmit={onSubmit} className="mt-8 space-y-5" noValidate>
              <div className="space-y-2">
                <Label htmlFor="reset-email">{t("auth.email")}</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="reset-email"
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
              <Button type="submit" className="w-full" size="lg" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="size-4 animate-spin" />}
                {t("auth.sendReset")}
              </Button>
            </form>
            <Link
              href="/login"
              className="mt-6 flex items-center justify-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-foreground"
            >
              <ArrowLeft className="size-4" /> {t("auth.backToSignIn")}
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
