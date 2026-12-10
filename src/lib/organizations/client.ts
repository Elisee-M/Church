"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getUserMemberships, type UserMembership } from "@/lib/auth/roles";
import { readActiveOrgCookie } from "./cookie";

/** Client-side counterpart of `resolveActiveOrganization`. */
export async function resolveActiveOrganizationClient(
  supabase: SupabaseClient,
): Promise<UserMembership | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const memberships = await getUserMemberships(supabase, user.id);
  if (!memberships.length) return null;

  const preferred = readActiveOrgCookie();
  return (
    memberships.find((membership) => membership.organizationId === preferred) ??
    memberships[0]
  );
}

/** Active organization id for client-side reads/writes. */
export async function requireActiveOrganizationId(supabase: SupabaseClient): Promise<string> {
  const active = await resolveActiveOrganizationClient(supabase);
  if (!active) {
    throw new Error("No organization selected. Create or select an organization first.");
  }
  return active.organizationId;
}
