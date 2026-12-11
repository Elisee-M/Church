import type { Metadata } from "next";
import { AdminDocuments } from "@/features/documents/admin-documents";
import { getActiveMembership } from "@/lib/organizations/server";

export const metadata: Metadata = {
  title: "Documents",
  description: "Private tenant documents for this organization.",
};

export default async function AdminDocumentsPage() {
  const membership = await getActiveMembership();
  const canUpload =
    membership?.role === "superadmin" ||
    membership?.role === "admin" ||
    membership?.role === "accountant" ||
    membership?.role === "property_manager";

  return <AdminDocuments canUpload={canUpload} />;
}
