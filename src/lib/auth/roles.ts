import type { SupabaseClient } from "@supabase/supabase-js";

export type AppRole =
  | "superadmin"
  | "admin"
  | "accountant"
  | "property_manager"
  | "viewer"
  | "tenant";

/** Portal a role signs into. Staff roles share the admin portal. */
export type PortalRole = "admin" | "accountant" | "tenant";

export const ROLE_HOME: Record<AppRole, string> = {
  superadmin: "/admin/dashboard",
  admin: "/admin/dashboard",
  property_manager: "/admin/dashboard",
  viewer: "/admin/dashboard",
  accountant: "/accountant/dashboard",
  tenant: "/tenant/dashboard",
};

export function portalRoleFor(role: AppRole): PortalRole {
  if (role === "tenant") return "tenant";
  if (role === "accountant") return "accountant";
  return "admin";
}

export function roleFromPath(pathname: string): PortalRole | null {
  if (pathname.startsWith("/admin")) return "admin";
  if (pathname.startsWith("/accountant")) return "accountant";
  if (pathname.startsWith("/tenant")) return "tenant";
  return null;
}

export function isPortalPath(pathname: string) {
  return Boolean(roleFromPath(pathname));
}

const PRIORITY: Record<AppRole, number> = {
  superadmin: 6,
  admin: 5,
  property_manager: 4,
  accountant: 3,
  viewer: 2,
  tenant: 1,
};

export type UserMembership = {
  organizationId: string;
  organizationName?: string;
  role: AppRole;
};

type RoleRow = {
  organization_id: string;
  role: string;
  organizations?: { name?: string | null } | { name?: string | null }[] | null;
};

function organizationName(row: RoleRow): string | undefined {
  const joined = row.organizations;
  if (!joined) return undefined;
  const value = Array.isArray(joined) ? joined[0] : joined;
  return value?.name ?? undefined;
}

/**
 * Every organization the user belongs to, with the role held in that
 * organization. The active organization is chosen by the caller.
 */
export async function getUserMemberships(
  supabase: SupabaseClient,
  userId: string,
): Promise<UserMembership[]> {
  const [rolesResult, platformResult] = await Promise.all([
    supabase
      .from("user_roles")
      .select("organization_id, role, organizations(name)")
      .eq("user_id", userId),
    supabase.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle(),
  ]);

  // A platform superadmin watches every organization, not just the ones where
  // they hold a membership. The table may not exist until the migration is
  // applied, so a failed lookup simply falls back to normal memberships.
  if (platformResult.data) {
    const { data: organizations, error: orgError } = await supabase
      .from("organizations")
      .select("id, name")
      .order("name", { ascending: true });
    if (orgError) {
      console.error("[roles] Failed to load organizations for superadmin:", orgError.message);
      return [];
    }
    return (organizations ?? []).map((organization) => ({
      organizationId: organization.id as string,
      organizationName: (organization.name as string | null) ?? undefined,
      role: "superadmin" as AppRole,
    }));
  }

  const { data, error } = rolesResult;
  if (error) {
    console.error("[roles] Failed to load memberships:", error.message);
    return [];
  }

  const rows = (data ?? []) as unknown as RoleRow[];
  const byOrganization = new Map<string, UserMembership>();

  for (const row of rows) {
    const role = row.role as AppRole;
    if (!PRIORITY[role]) continue;
    const existing = byOrganization.get(row.organization_id);
    if (!existing || PRIORITY[role] > PRIORITY[existing.role]) {
      byOrganization.set(row.organization_id, {
        organizationId: row.organization_id,
        organizationName: organizationName(row),
        role,
      });
    }
  }

  return Array.from(byOrganization.values()).sort((a, b) =>
    (a.organizationName ?? a.organizationId).localeCompare(b.organizationName ?? b.organizationId),
  );
}

/**
 * The user's highest-priority role, optionally restricted to one
 * organization. Prefer passing an organization id so a role held in one
 * workspace never leaks into another.
 */
export async function getUserRole(
  supabase: SupabaseClient,
  userId: string,
  organizationId?: string,
): Promise<AppRole | null> {
  const memberships = await getUserMemberships(supabase, userId);
  if (!memberships.length) return null;

  const scoped = organizationId
    ? memberships.filter((membership) => membership.organizationId === organizationId)
    : memberships;

  if (!scoped.length) return null;

  return scoped.reduce(
    (best, membership) => (PRIORITY[membership.role] > PRIORITY[best] ? membership.role : best),
    scoped[0].role,
  );
}
