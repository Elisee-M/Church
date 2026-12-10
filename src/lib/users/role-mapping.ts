import type { SystemUserRole } from "@/types";

const MANAGED_ROLES: SystemUserRole[] = [
  "Administrator",
  "Accountant",
  "Property Manager",
  "Tenant",
  "Viewer",
];

/**
 * Turn the roles a user holds in the active organization into the single label
 * shown in the UI. Membership roles win; the legacy profile label is only a
 * fallback for users who have not been migrated yet.
 */
export function roleFromMembership(
  dbRoles: string[] = [],
  managedRole?: string | null,
): SystemUserRole {
  if (dbRoles.includes("admin")) return "Administrator";
  if (dbRoles.includes("property_manager")) return "Property Manager";
  if (dbRoles.includes("accountant")) return "Accountant";
  if (dbRoles.includes("viewer")) return "Viewer";
  if (dbRoles.includes("tenant")) return "Tenant";
  if (managedRole && MANAGED_ROLES.includes(managedRole as SystemUserRole)) {
    return managedRole as SystemUserRole;
  }
  return "Viewer";
}

export function permissionsForRole(role: string): string[] {
  if (role === "Administrator") {
    return [
      "Manage users and roles",
      "Manage properties and agreements",
      "View and manage finances",
      "Access all reports and settings",
    ];
  }
  if (role === "Accountant") {
    return ["Record and verify payments", "Manage invoices and expenses", "View financial reports"];
  }
  if (role === "Property Manager") {
    return [
      "Manage properties, spaces and agreements",
      "Manage tenants",
      "View invoices and payments",
    ];
  }
  if (role === "Tenant") {
    return ["View own rentals and invoices", "View payment history and receipts"];
  }
  return ["View properties, tenants and agreements", "View invoices and payments"];
}
