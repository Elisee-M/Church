"use server";

import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type PasswordResetResult =
  | { ok: true }
  | { ok: false; message: string; notRegistered?: boolean };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Checks that the email belongs to a Genzura user before asking Supabase Auth
 * to send a recovery link. Uses the privileged client because profile rows are
 * protected by RLS and cannot be read by anonymous visitors.
 */
export async function requestPasswordResetAction(email: string): Promise<PasswordResetResult> {
  const normalized = (email ?? "").trim().toLowerCase();
  if (!EMAIL_PATTERN.test(normalized) || normalized.length > 254) {
    return { ok: false, message: "Enter a valid email address." };
  }

  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    return {
      ok: false,
      message: "Password reset is not configured right now. Please try again later.",
    };
  }

  try {
    const admin = createAdminClient();
    const { data: profile, error: lookupError } = await admin
      .from("profiles")
      .select("id")
      .eq("email", normalized)
      .limit(1)
      .maybeSingle();

    if (lookupError) {
      console.error("[password-reset] Profile lookup failed:", lookupError.message);
      return {
        ok: false,
        message: "Could not check your account right now. Please try again.",
      };
    }

    if (!profile) {
      return {
        ok: false,
        notRegistered: true,
        message: "This email is not registered in Genzura. Check the address or contact your administrator.",
      };
    }

    // Derive the redirect host from the request instead of trusting a client value.
    const requestHeaders = await headers();
    const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
    if (!host) {
      return { ok: false, message: "Could not determine the application URL. Please try again." };
    }
    const proto =
      requestHeaders.get("x-forwarded-proto") ??
      (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
    const redirectTo = `${proto}://${host}/auth/callback?next=/auth/reset-password`;

    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(normalized, { redirectTo });
    if (error) {
      console.error("[password-reset] Reset email failed:", error.message);
      return { ok: false, message: error.message || "Could not send the reset email." };
    }

    return { ok: true };
  } catch (error) {
    console.error(
      "[password-reset] Unexpected error:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { ok: false, message: "Could not send the reset email. Please try again." };
  }
}
