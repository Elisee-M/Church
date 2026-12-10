import type { Metadata } from "next";
import { ActivityWorkspace } from "@/features/audit/activity-workspace";

export const metadata: Metadata = {
  title: "Activity log",
  description: "Audited actions in this organization.",
};

export default function AdminActivityPage() {
  return <ActivityWorkspace />;
}
