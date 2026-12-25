import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getUserMemberships } from "@/lib/auth/roles";
import { sendEmail } from "@/lib/email/send-email";
import { verifySmtpConnection } from "@/lib/email/verify-smtp";
import {
  accountNotificationTemplate,
  otpVerificationTemplate,
  passwordChangedTemplate,
  passwordResetTemplate,
  type EmailTemplate,
} from "@/lib/email/templates";

export const runtime = "nodejs";

const requestSchema = z.object({
  to: z.string().trim().email().max(254),
  template: z
    .enum(["otp", "password_reset", "password_changed", "notification", "verify_smtp"])
    .default("notification"),
});

async function isSuperadmin(): Promise<boolean> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const memberships = await getUserMemberships(supabase, user.id);
  return memberships.some((membership) => membership.role === "superadmin");
}

function buildTestTemplate(template: z.infer<typeof requestSchema>["template"], origin: string): EmailTemplate {
  switch (template) {
    case "otp":
      return otpVerificationTemplate({ code: "123456" });
    case "password_reset":
      return passwordResetTemplate({ resetUrl: `${origin}/auth/reset-password` });
    case "password_changed":
      return passwordChangedTemplate();
    default:
      return accountNotificationTemplate({
        title: "Genzura email test",
        message: "This is a test notification from your local development environment.",
      });
  }
}

/**
 * Development-only SMTP test endpoint. Disabled outside `development`, and
 * restricted to signed-in superadmins even locally so it cannot be abused.
 */
export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (!(await isSuperadmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide a valid recipient email and template." },
      { status: 400 },
    );
  }

  if (parsed.data.template === "verify_smtp") {
    const result = await verifySmtpConnection();
    return NextResponse.json(result, { status: result.ok ? 200 : 502 });
  }

  const template = buildTestTemplate(parsed.data.template, new URL(request.url).origin);
  const result = await sendEmail({ to: parsed.data.to, ...template });
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
