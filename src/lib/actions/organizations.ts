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

export type CreateOrganizationResult =
  | { ok: true; organizationId: string; name: string }
  | { ok: false; message: string };

/**
 * Create a new organization and make the caller its first administrator.
 * Only a platform superadmin may create organizations; everyone else is added
 * to an existing workspace by a superadmin or an organization administrator.
 *
 * Failures are returned instead of thrown so the client always receives a
 * readable message (a thrown server-action error is masked in production).
 */
export async function createOrganizationAction(
  input: CreateOrganizationInput,
): Promise<CreateOrganizationResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, message: "Your session has expired. Sign in again." };

    const { data: isSuperadmin, error: superadminError } = await supabase.rpc("is_superadmin");
    if (superadminError) {
      console.error("[organizations] Role check failed:", superadminError.message);
      return { ok: false, message: "Could not check your permissions. Please try again." };
    }
    if (!isSuperadmin) {
      return { ok: false, message: "Only a superadmin can create an organization." };
    }

    const name = input.name?.trim();
    if (!name) return { ok: false, message: "Organization name is required." };

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      console.error(
        "[organizations] Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in this environment.",
      );
      return {
        ok: false,
        message: "The workspace could not be created because the server is not configured.",
      };
    }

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
      console.error("[organizations] Create failed:", organizationError?.message);
      return { ok: false, message: "Could not create the workspace. Please try again." };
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

      await setActiveOrganizationCookie(organizationId);
    } catch (error) {
      // Best-effort rollback so a failed onboarding does not leave an orphan
      // organization behind.
      try {
        await admin.from("organizations").delete().eq("id", organizationId);
      } catch {
        // ignore cleanup errors
      }
      console.error("[organizations] Setup failed:", error);
      return {
        ok: false,
        message:
          "The workspace was created but could not be prepared. Please try again or contact support.",
      };
    }

    return { ok: true, organizationId, name };
  } catch (error) {
    console.error("[organizations] Unexpected failure:", error);
    return { ok: false, message: "Could not create the workspace. Please try again." };
  }
}
