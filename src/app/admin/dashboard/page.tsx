import type { Metadata } from "next";
import { AdminDashboard } from "@/features/dashboard/admin-dashboard";
import { SuperadminDashboard } from "@/features/dashboard/superadmin-dashboard";
import { getActiveMembership } from "@/lib/organizations/server";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Church property, tenant and rent overview.",
};

export default async function AdminDashboardPage() {
  const membership = await getActiveMembership();

  if (membership?.role === "superadmin") {
    return <SuperadminDashboard activeOrganizationId={membership.organizationId} />;
  }

  return <AdminDashboard />;
}
