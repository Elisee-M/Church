import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/layout/logo";
import { OnboardingForm } from "@/features/onboarding/onboarding-form";

export const metadata: Metadata = {
  title: "Create your workspace",
};

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-[460px]">
        <div className="mb-7 flex flex-col items-start">
          <Logo priority className="h-16 md:h-20" />
          <p className="mt-2 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
            Property Management Made Simple.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-card md:p-7">
          <div className="mb-5">
            <h1 className="font-display text-xl font-semibold tracking-tight">Create your workspace</h1>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
              {user.email
                ? `Signed in as ${user.email}. Create an organization to get started.`
                : "Create an organization to get started."}
            </p>
          </div>
          <OnboardingForm />
        </div>
      </div>
    </main>
  );
}
