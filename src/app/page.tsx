import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserMemberships, ROLE_HOME } from "@/lib/auth/roles";

export default async function HomePage() {
  // Never send a returning user straight to the login screen. Check the
  // session first: middleware usually handles this, but the root page must be
  // correct on its own too (for example when middleware is bypassed).
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    redirect("/login");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const memberships = await getUserMemberships(supabase, user.id);
  if (!memberships.length) redirect("/onboarding");

  redirect(ROLE_HOME[memberships[0].role]);
}
