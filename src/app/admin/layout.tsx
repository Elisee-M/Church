import { PortalShell } from "@/components/layout/portal-shell";
import { getActiveMembership } from "@/lib/organizations/server";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const membership = await getActiveMembership();
  return (
    <PortalShell role="admin" membershipRole={membership?.role ?? "admin"}>
      {children}
    </PortalShell>
  );
}
