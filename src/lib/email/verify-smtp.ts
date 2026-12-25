import "server-only";

import { redactCredentials } from "./env";
import { getGmailTransporter } from "./transport";

export type SmtpVerificationResult = { ok: true } | { ok: false; message: string };

/** Verifies that the Gmail SMTP server accepts authentication. */
export async function verifySmtpConnection(): Promise<SmtpVerificationResult> {
  try {
    await getGmailTransporter().verify();
    return { ok: true };
  } catch (error) {
    const detail = redactCredentials(
      error instanceof Error ? error.message : "Unknown SMTP verification error",
    );
    console.error("[email] SMTP verification failed:", detail);
    return { ok: false, message: detail };
  }
}
