"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const PHONE_PATTERN = /^(?:\+?250)?0?7[2389]\d{7}$/;

export type RegistrationInput = {
  fullName: string;
  phone: string;
};

/**
 * Server actions must not throw for failures the user can act on. In a
 * production build React hides a thrown server-action error behind a generic
 * "Server Components render" error (minified React error #441), so the real
 * message never reaches the form. Every expected failure is returned as data.
 */
export type ActionResult = { ok: true } | { ok: false; message: string };

type SupabaseErrorLike = { code?: string; message?: string } | null | undefined;

function isMissingTable(error: SupabaseErrorLike) {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  return /relation .* does not exist|could not find the table/i.test(error.message ?? "");
}

function registrationUnavailable(error?: SupabaseErrorLike): ActionResult {
  if (isMissingTable(error)) {
    return {
      ok: false,
      message:
        "Registration is not set up on this deployment yet. Please contact the administrator.",
    };
  }
  return {
    ok: false,
    message: "Registration is not available right now. Please try again later.",
  };
}

function hasAdminConfig() {
  // Only the privileged client needs these two values. Checking first turns a
  // thrown "Missing ... key" error into a readable message for the visitor.
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export async function submitRegistrationAction(
  input: RegistrationInput,
): Promise<ActionResult> {
  try {
    const fullName = input?.fullName?.trim() ?? "";
    const phone = input?.phone?.replace(/[\s-]+/g, "").trim() ?? "";

    if (!fullName || fullName.length < 2) {
      return { ok: false, message: "Enter the full name of the person registering." };
    }
    if (!phone || !PHONE_PATTERN.test(phone)) {
      return {
        ok: false,
        message: "Enter a valid Rwandan phone number, for example 078 000 0000.",
      };
    }

    if (!hasAdminConfig()) {
      console.error(
        "[registration] Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in this environment.",
      );
      return registrationUnavailable();
    }

    const admin = createAdminClient();
    const { data: existing, error: existingError } = await admin
      .from("registration_requests")
      .select("id")
      .eq("phone", phone)
      .eq("status", "pending")
      .limit(1)
      .maybeSingle();

    if (existingError) {
      console.error("[registration] Lookup failed:", existingError.message);
      return registrationUnavailable(existingError);
    }
    if (existing) {
      return {
        ok: false,
        message: "A request with this phone number is already waiting for review.",
      };
    }

    const { error } = await admin.from("registration_requests").insert({
      full_name: fullName,
      phone,
    });

    if (error) {
      console.error("[registration] Insert failed:", error.message);
      return registrationUnavailable(error);
    }

    revalidatePath("/admin/registrations");
    return { ok: true };
  } catch (error) {
    // Last line of defence: never let an unexpected error cross the server
    // action boundary, where production would replace it with error #441.
    console.error("[registration] Unexpected failure:", error);
    return {
      ok: false,
      message: "Could not send your registration. Please try again.",
    };
  }
}

export async function reviewRegistrationAction(
  requestId: string,
  decision: "approved" | "rejected",
): Promise<ActionResult> {
  try {
    if (!requestId) return { ok: false, message: "Registration request is required." };
    if (decision !== "approved" && decision !== "rejected") {
      return { ok: false, message: "Choose whether to approve or reject the request." };
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, message: "Your session has expired. Sign in again." };

    const { data: isSuperadmin, error: roleError } = await supabase.rpc("is_superadmin");
    if (roleError) {
      console.error("[registration] Role check failed:", roleError.message);
      return { ok: false, message: "Could not check your permissions. Please try again." };
    }
    if (!isSuperadmin) {
      return { ok: false, message: "Only a superadmin can review registration requests." };
    }

    const { error } = await supabase
      .from("registration_requests")
      .update({
        status: decision,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", requestId);

    if (error) {
      console.error("[registration] Review failed:", error.message);
      return isMissingTable(error)
        ? {
            ok: false,
            message:
              "The registration requests table is missing. Apply the latest database migration.",
          }
        : { ok: false, message: "Could not update this request. Please try again." };
    }

    revalidatePath("/admin/registrations");
    revalidatePath("/admin/dashboard");
    return { ok: true };
  } catch (error) {
    console.error("[registration] Unexpected review failure:", error);
    return { ok: false, message: "Could not review this request. Please try again." };
  }
}
