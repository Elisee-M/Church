import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getUserMemberships, type UserMembership } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_ORG_COOKIE, ACTIVE_ORG_COOKIE_MAX_AGE } from "./constants";

/**
 * Resolve the organization the user is currently working in. The cookie is
 * only a preference: it is always validated against the user's memberships,
 * and falls back to the first membership when it is missing or stale.
 */
export async function resolveActiveOrganization(
  supabase: SupabaseClient,
  userId: string,
): Promise<UserMembership | null> {
  const memberships = await getUserMemberships(supabase, userId);
  if (!memberships.length) return null;

  const store = await cookies();
  const preferred = store.get(ACTIVE_ORG_COOKIE)?.value;

  return (
    memberships.find((membership) => membership.organizationId === preferred) ??
    memberships[0]
  );
}

/**
 * Read the signed-in user's active membership. Layouts use this to render the
 * navigation and role label for the workspace the user is actually in, rather
 * than assuming every staff member is an administrator.
 */
export const getActiveMembership = cache(
  async (): Promise<UserMembership | null> => {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    return resolveActiveOrganization(supabase, user.id);
  },
);

export async function setActiveOrganizationCookie(organizationId: string) {
  const store = await cookies();
  store.set(ACTIVE_ORG_COOKIE, organizationId, {
    path: "/",
    maxAge: ACTIVE_ORG_COOKIE_MAX_AGE,
    sameSite: "lax",
  });
}

export async function clearActiveOrganizationCookie() {
  const store = await cookies();
  store.set(ACTIVE_ORG_COOKIE, "", { path: "/", maxAge: 0, sameSite: "lax" });
}
