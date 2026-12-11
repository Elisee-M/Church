"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveActiveOrganization } from "@/lib/organizations/server";
import { permissionsForRole, roleFromMembership } from "@/lib/users/role-mapping";
import type { SystemUser } from "@/types";

export type ManagedUserRole = "Administrator" | "Accountant" | "Property Manager" | "Viewer" | "Tenant";

type ProfilePatch = {
  full_name?: string;
  email?: string;
  phone?: string | null;
  is_active?: boolean;
  managed_role?: ManagedUserRole;
};

type AuthPatch = {
  email?: string;
  email_confirm?: boolean;
  user_metadata?: Record<string, string | null>;
};

type RoleRow = { user_id: string; role: string };

type ProfileRow = {
  id: string;
  full_name?: string | null;
  email?: string | null;
  phone?: string | null;
  managed_role?: string | null;
  is_active?: boolean | null;
  updated_at?: string | null;
  created_at?: string | null;
};

export type InviteUserInput = {
  name: string;
  email: string;
  phone?: string;
  role: ManagedUserRole;
};

export type CreateUserInput = InviteUserInput & {
  password: string;
};

function mapRole(
  role: ManagedUserRole,
): "admin" | "accountant" | "property_manager" | "viewer" | "tenant" {
  if (role === "Administrator") return "admin";
  if (role === "Accountant") return "accountant";
  if (role === "Property Manager") return "property_manager";
  if (role === "Tenant") return "tenant";
  return "viewer";
}

async function requireAdminAndOrg() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated.");

  const active = await resolveActiveOrganization(supabase, user.id);
  if (!active) throw new Error("No organization selected. Create or select an organization first.");
  if (active.role !== "admin" && active.role !== "superadmin") {
    throw new Error("Only administrators can manage users.");
  }

  return { actorId: user.id, orgId: active.organizationId };
}

async function ensureProfileAndRole(opts: {
  userId: string;
  orgId: string;
  actorId: string;
  input: { name: string; email: string; phone?: string; role: ManagedUserRole };
}) {
  const admin = createAdminClient();
  const { error: profileError } = await admin.from("profiles").upsert({
    id: opts.userId,
    full_name: opts.input.name,
    email: opts.input.email,
    phone: opts.input.phone ?? null,
    is_active: true,
    managed_role: opts.input.role,
  });
  if (profileError) throw new Error(profileError.message);

  // Replace org roles to keep access-control role in sync with selected managed role
  await admin.from("user_roles").delete().eq("user_id", opts.userId).eq("organization_id", opts.orgId);
  const dbRole = mapRole(opts.input.role);
  if (dbRole) {
    const { error: roleError } = await admin.from("user_roles").insert({
      user_id: opts.userId,
      organization_id: opts.orgId,
      role: dbRole,
      created_by: opts.actorId,
    });
    if (roleError) throw new Error(roleError.message);
  }
}

export async function inviteUserAction(input: InviteUserInput) {
  const { actorId, orgId } = await requireAdminAndOrg();
  const admin = createAdminClient();
  const redirectTo = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/auth/callback`;

  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(input.email, {
    data: { full_name: input.name, phone: input.phone ?? null },
    redirectTo,
  });

  if (inviteError || !invited.user) {
    throw new Error(inviteError?.message ?? "Could not invite user.");
  }

  await ensureProfileAndRole({ userId: invited.user.id, orgId, actorId, input });
  return { userId: invited.user.id, invited: true };
}

export async function createUserAction(input: CreateUserInput) {
  const { actorId, orgId } = await requireAdminAndOrg();
  const admin = createAdminClient();

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: { full_name: input.name, phone: input.phone ?? null },
  });

  if (createError || !created.user) {
    throw new Error(createError?.message ?? "Could not create user.");
  }

  await ensureProfileAndRole({ userId: created.user.id, orgId, actorId, input });
  return { userId: created.user.id, created: true };
}

export type UpdateManagedUserInput = {
  userId: string;
  name?: string;
  email?: string;
  phone?: string;
  role?: ManagedUserRole;
  status?: "active" | "suspended";
};

export async function updateManagedUserAction(input: UpdateManagedUserInput) {
  const { actorId, orgId } = await requireAdminAndOrg();
  if (!input.userId) throw new Error("User is required.");
  const admin = createAdminClient();

  if (input.role !== undefined) {
    const { data: currentRoles, error: currentError } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", input.userId)
      .eq("organization_id", orgId);
    if (currentError) throw new Error(currentError.message);

    const wasAdmin = (currentRoles ?? []).some((row) => row.role === "admin");
    if (wasAdmin && mapRole(input.role) !== "admin") {
      const { count, error: countError } = await admin
        .from("user_roles")
        .select("*", { count: "exact", head: true })
        .eq("organization_id", orgId)
        .eq("role", "admin");
      if (countError) throw new Error(countError.message);
      if ((count ?? 0) <= 1) {
        throw new Error("This is the last administrator. Promote another administrator first.");
      }
    }
  }

  const profilePatch: ProfilePatch = {};
  if (input.name !== undefined) profilePatch.full_name = input.name;
  if (input.email !== undefined) profilePatch.email = input.email;
  if (input.phone !== undefined) profilePatch.phone = input.phone ?? null;
  if (input.status !== undefined) profilePatch.is_active = input.status === "active";
  if (input.role !== undefined) profilePatch.managed_role = input.role;

  const authPatch: AuthPatch = {};
  if (input.email !== undefined) {
    authPatch.email = input.email;
    authPatch.email_confirm = true;
  }
  if (input.name !== undefined || input.phone !== undefined || input.role !== undefined) {
    authPatch.user_metadata = {
      ...(input.name !== undefined ? { full_name: input.name } : {}),
      ...(input.phone !== undefined ? { phone: input.phone ?? null } : {}),
      ...(input.role !== undefined ? { managed_role: input.role } : {}),
    };
  }

  if (Object.keys(authPatch).length > 0) {
    const { error } = await admin.auth.admin.updateUserById(input.userId, authPatch);
    if (error) throw new Error(error.message);
  }

  if (Object.keys(profilePatch).length > 0) {
    const { error } = await admin.from("profiles").update(profilePatch).eq("id", input.userId);
    if (error) throw new Error(error.message);
  }

  if (input.role !== undefined) {
    // Replace roles for this org to keep access-control role in sync with selected managed role
    const dbRole = mapRole(input.role);
    await admin.from("user_roles").delete().eq("user_id", input.userId).eq("organization_id", orgId);
    if (dbRole) {
      const { error } = await admin.from("user_roles").insert({
        user_id: input.userId,
        organization_id: orgId,
        role: dbRole,
        created_by: actorId,
      });
      if (error) throw new Error(error.message);
    }
  }

  return { updated: true };
}

export async function addExistingMemberAction(input: {
  email: string;
  role: ManagedUserRole;
}) {
  const { actorId, orgId } = await requireAdminAndOrg();
  const email = input.email.trim().toLowerCase();
  if (!email) throw new Error("Enter the email address of an existing account.");

  const admin = createAdminClient();
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id, full_name, email")
    .ilike("email", email)
    .limit(1)
    .maybeSingle();
  if (profileError) throw new Error(profileError.message);
  if (!profile) {
    throw new Error("No Genzura account uses that email. Send an invitation instead.");
  }

  const dbRole = mapRole(input.role);
  await admin.from("user_roles").delete().eq("user_id", profile.id).eq("organization_id", orgId);
  const { error: roleError } = await admin.from("user_roles").insert({
    user_id: profile.id,
    organization_id: orgId,
    role: dbRole,
    created_by: actorId,
  });
  if (roleError) throw new Error(roleError.message);

  return { userId: profile.id, added: true };
}

/**
 * Remove a member from the active organization. The account itself and any
 * memberships in other organizations stay untouched.
 */
export async function removeOrganizationMemberAction(userId: string) {
  const { actorId, orgId } = await requireAdminAndOrg();
  if (!userId) throw new Error("User is required.");
  if (userId === actorId) {
    throw new Error("You cannot remove your own membership from this workspace.");
  }

  const admin = createAdminClient();
  const { data: roles, error: rolesError } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("organization_id", orgId);
  if (rolesError) throw new Error(rolesError.message);
  if (!roles?.length) throw new Error("This user is not a member of the active workspace.");

  if (roles.some((row) => row.role === "admin")) {
    const { count, error: countError } = await admin
      .from("user_roles")
      .select("*", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .eq("role", "admin");
    if (countError) throw new Error(countError.message);
    if ((count ?? 0) <= 1) {
      throw new Error("This is the last administrator. Promote another administrator first.");
    }
  }

  const { error } = await admin
    .from("user_roles")
    .delete()
    .eq("user_id", userId)
    .eq("organization_id", orgId);
  if (error) throw new Error(error.message);
  return { removed: true };
}

export async function setUserPasswordAction(userId: string, password: string) {
  await requireAdminAndOrg();
  if (!userId) throw new Error("User is required.");
  if (!password || password.length < 8) throw new Error("Password must be at least 8 characters.");

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(userId, { password });
  if (error) throw new Error(error.message);
  return { updated: true };
}

export async function listManagedUsersAction(): Promise<SystemUser[]> {
  const { orgId } = await requireAdminAndOrg();
  const admin = createAdminClient();

  const { data: roles, error: rErr } = await admin
    .from("user_roles")
    .select("user_id, role")
    .eq("organization_id", orgId);
  if (rErr) throw new Error(rErr.message);

  const rolesByUser = new Map<string, string[]>();
  for (const r of (roles ?? []) as RoleRow[]) {
    const list = rolesByUser.get(r.user_id) ?? [];
    list.push(r.role);
    rolesByUser.set(r.user_id, list);
  }

  const memberIds = Array.from(rolesByUser.keys());
  if (!memberIds.length) return [];

  // Only profiles that are members of the active organization.
  const { data: profiles, error: pErr } = await admin
    .from("profiles")
    .select("*")
    .in("id", memberIds)
    .order("created_at", { ascending: false });
  if (pErr) throw new Error(pErr.message);

  const allProfiles = (profiles ?? []) as ProfileRow[];
  return allProfiles.map((p) => {
    const rs = rolesByUser.get(p.id) ?? [];
    const role = roleFromMembership(rs, p.managed_role);
    return {
      id: p.id,
      name: p.full_name ?? p.email ?? "User",
      email: p.email ?? "",
      phone: p.phone ?? "",
      role,
      status: p.is_active === false ? "suspended" : "active",
      lastActive: p.updated_at ?? p.created_at ?? "",
      permissions: permissionsForRole(role),
    } as SystemUser;
  });
}
