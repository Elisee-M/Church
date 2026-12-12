import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { resolveActiveOrganization } from "@/lib/organizations/server";
import { ROLE_HOME } from "@/lib/auth/roles";
import { Logo } from "@/components/layout/logo";
import { OnboardingForm } from "@/features/onboarding/onboarding-form";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Create your workspace",
};

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
        <div className="w-full max-w-[460px] rounded-card bg-surface p-6 md:p-8">
          <Logo className="h-16 md:h-20" />
          <h1 className="mt-6 font-display text-2xl font-semibold tracking-[-0.02em]">
            Sign in required
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Sign in first, then a superadmin can add you to an organization or create one.
          </p>
          <Button asChild className="mt-6">
            <Link href="/login">Go to sign in</Link>
          </Button>
        </div>
      </main>
    );
  }

  const { data: isSuperadmin } = await supabase.rpc("is_superadmin");

  if (!isSuperadmin) {
    const active = await resolveActiveOrganization(supabase, user.id);
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
        <div className="w-full max-w-[460px]">
          <div className="mb-7 flex flex-col items-start">
            <Logo priority className="h-16 md:h-20" />
            <p className="mt-2 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
              Property Management Made Simple.
            </p>
          </div>

          <div className="rounded-card bg-surface p-6 md:p-8">
            <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
              No workspace access
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              You are signed in as <span className="font-medium text-foreground">{user.email}</span>.
              Only a superadmin can create a new organization. Ask your superadmin to add you to a
              workspace.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {active && (
                <Button asChild>
                  <Link href={ROLE_HOME[active.role]}>Go to my workspace</Link>
                </Button>
              )}
              <Button asChild variant="outline">
                <a href="/auth/signout">Sign out</a>
              </Button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-[460px]">
        <div className="mb-7 flex flex-col items-start">
          <Logo priority className="h-16 md:h-20" />
          <p className="mt-2 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
            Property Management Made Simple.
          </p>
        </div>

        <div className="rounded-card bg-surface p-6 md:p-8">
          <div className="mb-5">
            <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
              Create a new organization
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {user.email
                ? `Signed in as ${user.email}. You will be the first administrator of this organization.`
                : "You will be the first administrator of this organization."}
            </p>
          </div>
          <OnboardingForm />
        </div>
      </div>
    </main>
  );
}
