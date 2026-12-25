import "server-only";

const GMAIL_HOST = "smtp.gmail.com";
const GMAIL_PORT = 465;

export type GmailConfig = {
  host: string;
  port: number;
  user: string;
  pass: string;
};

/**
 * Reads Gmail SMTP credentials from the server environment only.
 * Never import this module into client code.
 */
export function getGmailConfig(): GmailConfig {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD;

  if (!user || !pass) {
    throw new Error(
      "Gmail SMTP is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in your server environment.",
    );
  }

  return { host: GMAIL_HOST, port: GMAIL_PORT, user, pass };
}

/** Removes SMTP credentials from error text before logging or returning it. */
export function redactCredentials(message: string): string {
  let safe = message;
  const pass = process.env.GMAIL_APP_PASSWORD;
  const user = process.env.GMAIL_USER?.trim();
  if (pass) safe = safe.replaceAll(pass, "[redacted]");
  if (user) safe = safe.replaceAll(user, "[redacted]");
  return safe;
}
