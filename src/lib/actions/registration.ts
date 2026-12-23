"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const PHONE_PATTERN = /^(?:\+?250)?0?7[2389]\d{7}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type RegistrationInput = {
  fullName: string;
  email: string;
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

function isMissingSchema(error: SupabaseErrorLike) {
  if (!error) return false;
  if (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    error.code === "42703" ||
    error.code === "PGRST204"
  ) {
    return true;
  }
  return /relation .* does not exist|could not find the table|could not find the '.*' column|column .* does not exist/i.test(
    error.message ?? "",
  );
}

function isMissingColumn(error: SupabaseErrorLike) {
  if (!error) return false;
  if (error.code === "42703" || error.code === "PGRST204") return true;
  return /could not find the '.*' column|column .* does not exist/i.test(error.message ?? "");
}

function registrationUnavailable(error?: SupabaseErrorLike): ActionResult {
  if (isMissingSchema(error)) {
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
    const email = input?.email?.trim().toLowerCase() ?? "";
    const phone = input?.phone?.replace(/[\s-]+/g, "").trim() ?? "";

    if (!fullName || fullName.length < 2) {
      return { ok: false, message: "Enter the full name of the person registering." };
    }
    if (!email || !EMAIL_PATTERN.test(email)) {
      return { ok: false, message: "Enter a valid email address." };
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
      return {
        ok: false,
        message:
          "Registration is not configured on this server. Please contact the administrator.",
      };
    }

    const admin = createAdminClient();
    const phoneLookup = await admin
      .from("registration_requests")
      .select("id")
      .eq("phone", phone)
      .eq("status", "pending")
      .limit(1)
      .maybeSingle();

    if (phoneLookup.error) {
      console.error("[registration] Phone lookup failed:", phoneLookup.error.message);
      return registrationUnavailable(phoneLookup.error);
    }
    if (phoneLookup.data) {
      return {
        ok: false,
        message: "A request with this phone number is already waiting for review.",
      };
    }

    // The email column was added later. If this database has not run the
    // migration yet, keep the request instead of failing the whole signup:
    // the superadmin can still enter the email when confirming it.
    const emailLookup = await admin
      .from("registration_requests")
      .select("id")
      .eq("email", email)
      .eq("status", "pending")
      .limit(1)
      .maybeSingle();

    if (emailLookup.error && !isMissingColumn(emailLookup.error)) {
      console.error("[registration] Email lookup failed:", emailLookup.error.message);
      return registrationUnavailable(emailLookup.error);
    }
    if (emailLookup.data) {
      return {
        ok: false,
        message: "A request with this email address is already waiting for review.",
      };
    }

    let inserted = await admin.from("registration_requests").insert({
      full_name: fullName,
      email,
      phone,
    });

    if (inserted.error && isMissingColumn(inserted.error)) {
      console.warn(
        "[registration] Email column is missing; saving the request without it. Apply 20261224000000_registration_email.sql.",
      );
      inserted = await admin.from("registration_requests").insert({
        full_name: fullName,
        phone,
      });
    }

    if (inserted.error) {
      console.error("[registration] Insert failed:", inserted.error.message);
      return registrationUnavailable(inserted.error);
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
  password?: string,
  email?: string,
): Promise<ActionResult> {
  try {
    const defaultPassword = password?.trim() ?? "";
    if (!requestId) return { ok: false, message: "Registration request is required." };
    if (decision !== "approved" && decision !== "rejected") {
      return { ok: false, message: "Choose whether to approve or reject the request." };
    }
    if (decision === "approved" && defaultPassword.length < 8) {
      return {
        ok: false,
        message: "Set a default password with at least 8 characters for the new account.",
      };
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
    if (!hasAdminConfig()) {
      console.error(
        "[registration] Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in this environment.",
      );
      return {
        ok: false,
        message: "The server is not configured to create accounts. Contact the administrator.",
      };
    }

    const admin = createAdminClient();
    const { data: request, error: requestError } = await admin
      .from("registration_requests")
      .select("*")
      .eq("id", requestId)
      .maybeSingle();

    if (requestError) {
      console.error("[registration] Request lookup failed:", requestError.message);
      return registrationUnavailable(requestError);
    }
    if (!request) return { ok: false, message: "This registration request no longer exists." };
    if (request.status !== "pending") {
      return { ok: false, message: "This request has already been reviewed." };
    }

    let createdUserId: string | null = null;

    if (decision === "approved") {
      const approvalEmail = ((email ?? request.email) ?? "").trim().toLowerCase();
      if (!EMAIL_PATTERN.test(approvalEmail)) {
        return { ok: false, message: "Enter a valid email address for the new account." };
      }

      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email: approvalEmail,
        password: defaultPassword,
        email_confirm: true,
        user_metadata: { full_name: request.full_name, phone: request.phone },
      });

      if (createError || !created.user) {
        const alreadyExists = /already|registered|exists/i.test(createError?.message ?? "");
        console.error("[registration] Account creation failed:", createError?.message);
        return {
          ok: false,
          message: alreadyExists
            ? "An account with this email already exists. Set its password from the Users page instead."
            : "Could not create the login account. Please try again.",
        };
      }
      createdUserId = created.user.id;

      const { error: profileError } = await admin.from("profiles").upsert({
        id: createdUserId,
        full_name: request.full_name,
        email: approvalEmail,
        phone: request.phone,
        is_active: true,
      });
      if (profileError) {
        console.error("[registration] Profile creation failed:", profileError.message);
        await admin.auth.admin.deleteUser(createdUserId);
        return { ok: false, message: "Could not prepare the user profile. Please try again." };
      }
    }

    const { error: updateError } = await admin
      .from("registration_requests")
      .update({
        status: decision,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", requestId);

    if (updateError) {
      console.error("[registration] Review failed:", updateError.message);
      if (createdUserId) await admin.auth.admin.deleteUser(createdUserId);
      return isMissingSchema(updateError)
        ? {
            ok: false,
            message:
              "The registration requests table is missing a column. Apply the latest database migration.",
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
