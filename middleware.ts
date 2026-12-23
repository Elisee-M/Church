import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { getUserMemberships, portalRoleFor, ROLE_HOME, roleFromPath } from "@/lib/auth/roles";
import { ACTIVE_ORG_COOKIE, ACTIVE_ORG_COOKIE_MAX_AGE } from "@/lib/organizations/constants";

const ONBOARDING_PATH = "/onboarding";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow static/assets/api internals
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/assets") ||
    pathname === "/favicon.ico" ||
    /\.[^/]+$/.test(pathname)
  ) {
    return NextResponse.next();
  }

  // If env vars are missing, let request through so app can show setup errors in UI where appropriate.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    return NextResponse.next();
  }

  const { supabaseResponse, user, supabase } = await updateSession(request);

  const requiredRole = roleFromPath(pathname);

  if (!user) {
    // The bare "/" URL is resolved by the page itself, which checks the
    // session before sending a returning user to the login screen.
    if (requiredRole || pathname === ONBOARDING_PATH) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      if (pathname !== ONBOARDING_PATH) url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
    return supabaseResponse;
  }

  // A user can belong to many organizations, each with its own role.
  const memberships = await getUserMemberships(supabase, user.id);

  if (!memberships.length) {
    if (pathname === ONBOARDING_PATH) return supabaseResponse;
    const url = request.nextUrl.clone();
    url.pathname = ONBOARDING_PATH;
    url.search = "";
    return NextResponse.redirect(url);
  }

  const cookieOrg = request.cookies.get(ACTIVE_ORG_COOKIE)?.value;
  const active =
    memberships.find((membership) => membership.organizationId === cookieOrg) ?? memberships[0];

  if (cookieOrg !== active.organizationId) {
    supabaseResponse.cookies.set(ACTIVE_ORG_COOKIE, active.organizationId, {
      path: "/",
      maxAge: ACTIVE_ORG_COOKIE_MAX_AGE,
      sameSite: "lax",
    });
  }

  const role = active.role;
  const home = ROLE_HOME[role];

  if (pathname === "/" || pathname === "/login" || pathname === "/forgot-password") {
    const url = request.nextUrl.clone();
    url.pathname = home;
    url.search = "";
    return NextResponse.redirect(url);
  }

  // Signed-in users can always create another organization.
  if (pathname === ONBOARDING_PATH) {
    return supabaseResponse;
  }

  if (requiredRole && portalRoleFor(role) !== requiredRole) {
    const url = request.nextUrl.clone();
    url.pathname = home;
    url.search = "";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
