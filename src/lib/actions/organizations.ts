"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { setActiveOrganizationCookie } from "@/lib/organizations/server";

export type CreateOrganizationInput = {
  name: string;
  legalName?: string;
  email?: string;
  phone?: string;
  address?: string;
};

/**
 * Create a new organization and make the caller its first administrator.
 * Only a platform superadmin may create organizations; everyone else is added
 * to an existing workspace by a superadmin or an organization administrator.
 */
export async function createOrganizationAction(input: CreateOrganizationInput) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated.");

  const { data: isSuperadmin, error: superadminError } = await supabase.rpc("is_superadmin");
  if (superadminError) throw new Error(superadminError.message);
  if (!isSuperadmin) throw new Error("Only a superadmin can create an organization.");

  const name = input.name?.trim();
  if (!name) throw new Error("Organization name is required.");

  const admin = createAdminClient();

  const { data: organization, error: organizationError } = await admin
    .from("organizations")
    .insert({
      name,
      legal_name: input.legalName?.trim() || null,
      email: input.email?.trim() || null,
      phone: input.phone?.trim() || null,
      address: input.address?.trim() || null,
    })
    .select("id")
    .single();

  if (organizationError || !organization) {
    throw new Error(organizationError?.message ?? "Could not create organization.");
  }

  const organizationId = organization.id as string;

  try {
    const { error: settingsError } = await admin.from("organization_settings").upsert(
      { organization_id: organizationId },
      { onConflict: "organization_id" },
    );
    if (settingsError) throw new Error(settingsError.message);

    const { error: roleError } = await admin.from("user_roles").insert({
      user_id: user.id,
      organization_id: organizationId,
      role: "admin",
      created_by: user.id,
    });
    if (roleError) throw new Error(roleError.message);
  } catch (error) {
    // Best-effort rollback so a failed onboarding does not leave an orphan
    // organization behind.
    try {
      await admin.from("organizations").delete().eq("id", organizationId);
    } catch {
      // ignore cleanup errors
    }
    throw error;
  }

  await setActiveOrganizationCookie(organizationId);
  return { organizationId, name };
}
