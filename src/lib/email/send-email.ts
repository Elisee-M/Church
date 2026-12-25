import "server-only";

import { z } from "zod";
import { getGmailConfig, redactCredentials } from "./env";
import { getGmailTransporter } from "./transport";

export type SendEmailResult =
  | { ok: true; messageId: string }
  | { ok: false; message: string };

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
};

const emailSchema = z.string().trim().email().max(254);
const sendEmailSchema = z.object({
  to: z.union([emailSchema, z.array(emailSchema).min(1).max(20)]),
  subject: z.string().trim().min(1).max(200),
  html: z.string().min(1),
  text: z.string().optional(),
  replyTo: emailSchema.optional(),
});

/** Creates a plain-text fallback from HTML when the caller does not supply one. */
function htmlToPlainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|h[1-6]|li)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Sends an email through Gmail SMTP. Returns a typed result instead of throwing
 * so callers can handle delivery failures gracefully. Credentials are never
 * included in return values or logs.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const parsed = sendEmailSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid email recipient, subject or content." };
  }

  try {
    const { user } = getGmailConfig();
    const { to, html, text, replyTo } = parsed.data;
    const subject = parsed.data.subject.replace(/[\r\n]+/g, " ");
    const info = await getGmailTransporter().sendMail({
      from: `"Genzura" <${user}>`,
      to,
      subject,
      html,
      text: text ?? htmlToPlainText(html),
      ...(replyTo ? { replyTo } : {}),
    });

    return { ok: true, messageId: info.messageId };
  } catch (error) {
    const detail = redactCredentials(
      error instanceof Error ? error.message : "Unknown SMTP error",
    );
    console.error("[email] Delivery failed:", detail);
    return { ok: false, message: `Could not send email: ${detail}` };
  }
}
