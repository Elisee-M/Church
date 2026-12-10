import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserMemberships, ROLE_HOME } from "@/lib/auth/roles";
import { ACTIVE_ORG_COOKIE, ACTIVE_ORG_COOKIE_MAX_AGE } from "@/lib/organizations/constants";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");
  const type = searchParams.get("type");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      if (type === "recovery" || next === "/auth/reset-password") {
        return NextResponse.redirect(`${origin}/auth/reset-password`);
      }
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const memberships = await getUserMemberships(supabase, user.id);
        if (!memberships.length) {
          return NextResponse.redirect(`${origin}/onboarding`);
        }

        const active = memberships[0];
        const destination = next && next.startsWith("/") ? next : ROLE_HOME[active.role];
        const response = NextResponse.redirect(`${origin}${destination}`);
        response.cookies.set(ACTIVE_ORG_COOKIE, active.organizationId, {
          path: "/",
          maxAge: ACTIVE_ORG_COOKIE_MAX_AGE,
          sameSite: "lax",
        });
        return response;
      }
      return NextResponse.redirect(`${origin}/login`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback`);
}
