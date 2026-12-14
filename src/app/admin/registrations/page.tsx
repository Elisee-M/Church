import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getActiveMembership } from "@/lib/organizations/server";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  RegistrationReviewList,
  type RegistrationRequestRow,
} from "@/features/registrations/registration-review-list";

export const metadata: Metadata = {
  title: "Registration requests",
  description: "Review and confirm people who asked to register.",
};

export default async function AdminRegistrationsPage() {
  const membership = await getActiveMembership();
  if (membership?.role !== "superadmin") redirect("/admin/dashboard");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("registration_requests")
    .select("id, full_name, phone, status, created_at, reviewed_at")
    .order("created_at", { ascending: false });

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Registration requests"
        description="People who asked to register with a name and phone number. Confirm only after checking who they are."
        badge={<Badge variant="navy">Superadmin</Badge>}
      />

      {error ? (
        <div className="rounded-card bg-surface p-6">
          <p className="font-display text-lg font-semibold">Registration requests are not set up</p>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            The database table is missing or could not be read. Apply{" "}
            <code className="rounded-md bg-background px-1.5 py-0.5 text-xs">
              20261215000000_registration_requests.sql
            </code>{" "}
            to Supabase, then reload this page.
          </p>
          <p className="mt-3 text-xs text-muted-foreground">{error.message}</p>
          <Button asChild variant="outline" size="sm" className="mt-6">
            <Link href="/admin/dashboard">Back to dashboard</Link>
          </Button>
        </div>
      ) : (
        <RegistrationReviewList requests={(data ?? []) as RegistrationRequestRow[]} />
      )}
    </div>
  );
}
