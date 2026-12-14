"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const PHONE_PATTERN = /^(?:\+?250)?0?7[2389]\d{7}$/;

export type RegistrationInput = {
  fullName: string;
  phone: string;
};

export async function submitRegistrationAction(input: RegistrationInput) {
  const fullName = input.fullName?.trim();
  const phone = input.phone?.replace(/\s+/g, "").trim();

  if (!fullName || fullName.length < 2) {
    throw new Error("Enter the full name of the person registering.");
  }
  if (!phone || !PHONE_PATTERN.test(phone)) {
    throw new Error("Enter a valid Rwandan phone number, for example 078 000 0000.");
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
    throw new Error("Registration is not available right now. Please try again later.");
  }
  if (existing) {
    throw new Error("A request with this phone number is already waiting for review.");
  }

  const { error } = await admin.from("registration_requests").insert({
    full_name: fullName,
    phone,
  });

  if (error) {
    console.error("[registration] Insert failed:", error.message);
    throw new Error("Registration is not available right now. Please try again later.");
  }

  return { submitted: true };
}

export async function reviewRegistrationAction(
  requestId: string,
  decision: "approved" | "rejected",
) {
  if (!requestId) throw new Error("Registration request is required.");
  if (decision !== "approved" && decision !== "rejected") {
    throw new Error("Choose whether to approve or reject the request.");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated.");

  const { data: isSuperadmin, error: roleError } = await supabase.rpc("is_superadmin");
  if (roleError) throw new Error(roleError.message);
  if (!isSuperadmin) throw new Error("Only a superadmin can review registration requests.");

  const { error } = await supabase
    .from("registration_requests")
    .update({
      status: decision,
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", requestId);

  if (error) throw new Error(error.message);

  revalidatePath("/admin/registrations");
  revalidatePath("/admin/dashboard");
  return { reviewed: true };
}
