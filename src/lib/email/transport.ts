import "server-only";

import nodemailer, { type Transporter } from "nodemailer";
import { getGmailConfig } from "./env";

let transporter: Transporter | null = null;

/**
 * Reusable Gmail SMTP transporter (implicit TLS on port 465).
 * Created lazily so importing the module never requires credentials, and
 * non-pooled so serverless invocations do not leave idle sockets open.
 */
export function getGmailTransporter(): Transporter {
  if (!transporter) {
    const { host, port, user, pass } = getGmailConfig();
    transporter = nodemailer.createTransport({
      host,
      port,
      secure: true,
      auth: { user, pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
  }
  return transporter;
}
