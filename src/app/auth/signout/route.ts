import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { clearActiveOrganizationCookie } from "@/lib/organizations/server";

export async function POST(request: Request) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  await clearActiveOrganizationCookie();
  const { origin } = new URL(request.url);
  return NextResponse.redirect(`${origin}/login`, { status: 303 });
}

export async function GET(request: Request) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  await clearActiveOrganizationCookie();
  const { origin } = new URL(request.url);
  return NextResponse.redirect(`${origin}/login`);
}
