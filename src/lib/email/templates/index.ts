import { escapeHtml, renderEmailLayout, safeUrl, type EmailAction } from "./layout";

export type EmailTemplate = {
  subject: string;
  html: string;
  text: string;
};

export type OtpEmailOptions = {
  code: string;
  recipientName?: string;
  expiresInMinutes?: number;
};

export type PasswordResetEmailOptions = {
  resetUrl: string;
  recipientName?: string;
  expiresInMinutes?: number;
};

export type PasswordChangedEmailOptions = {
  recipientName?: string;
  changedAt?: string;
};

export type AccountNotificationEmailOptions = {
  title: string;
  message: string;
  recipientName?: string;
  action?: EmailAction;
  footerNote?: string;
};

function greeting(recipientName?: string) {
  return recipientName?.trim() ? `Hello ${recipientName.trim()},` : "Hello,";
}

export function otpVerificationTemplate({
  code,
  recipientName,
  expiresInMinutes = 10,
}: OtpEmailOptions): EmailTemplate {
  if (!/^\d{6}$/.test(code)) {
    throw new Error("OTP code must be exactly 6 digits.");
  }

  const subject = `Your Genzura verification code: ${code}`;
  const html = renderEmailLayout({
    title: "Verify your Genzura account",
    previewText: `Your verification code is ${code}.`,
    heading: "Verify your email",
    intro: greeting(recipientName),
    bodyHtml: `<tr>
      <td style="padding:0 0 20px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#4B5563;">
        Use the 6-digit code below to finish verifying your Genzura account:
      </td>
    </tr>
    <tr>
      <td align="center" bgcolor="#F4F5F7" style="padding:24px 16px;border:1px solid #E7E9EE;border-radius:12px;">
        <span style="font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:700;letter-spacing:8px;color:#111827;">${code}</span>
      </td>
    </tr>
    <tr>
      <td style="padding:20px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#4B5563;">
        This code expires in ${expiresInMinutes} minutes. If you did not request it, you can safely ignore this email.
      </td>
    </tr>`,
  });

  return {
    subject,
    html,
    text: `${greeting(recipientName)}\n\nUse this 6-digit code to verify your Genzura account: ${code}\n\nThis code expires in ${expiresInMinutes} minutes. If you did not request it, you can safely ignore this email.\n\nGenzura · Property Management Made Simple`,
  };
}

export function passwordResetTemplate({
  resetUrl,
  recipientName,
  expiresInMinutes = 10,
}: PasswordResetEmailOptions): EmailTemplate {
  const url = safeUrl(resetUrl);
  if (url === "#") {
    throw new Error("Password reset URL must be an absolute http(s) link.");
  }
  const subject = "Reset your Genzura password";
  const html = renderEmailLayout({
    title: subject,
    previewText: "Use the link in this email to choose a new password.",
    heading: "Reset your password",
    intro: greeting(recipientName),
    bodyHtml: `<tr>
      <td style="padding:0 0 8px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#4B5563;">
        We received a request to reset the password for your Genzura account. Use the button below to choose a new password.
      </td>
    </tr>
    <tr>
      <td style="padding:0 0 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#4B5563;">
        This link expires in ${expiresInMinutes} minutes. If you did not request a reset, no action is needed.
      </td>
    </tr>
    <tr>
      <td style="padding:0 0 8px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#4B5563;word-break:break-all;">
        Button not working? Open this link:<br />
        <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="color:#1F6FE5;text-decoration:underline;">${escapeHtml(url)}</a>
      </td>
    </tr>`,
    action: { label: "Reset password", url },
  });

  return {
    subject,
    html,
    text: `${greeting(recipientName)}\n\nWe received a request to reset the password for your Genzura account.\n\nReset your password: ${url}\n\nThis link expires in ${expiresInMinutes} minutes. If you did not request a reset, no action is needed.\n\nGenzura · Property Management Made Simple`,
  };
}

export function passwordChangedTemplate({
  recipientName,
  changedAt,
}: PasswordChangedEmailOptions = {}): EmailTemplate {
  const subject = "Your Genzura password was changed";
  const when = changedAt ? ` on ${changedAt}` : "";
  const html = renderEmailLayout({
    title: subject,
    previewText: "Your Genzura password has been updated.",
    heading: "Password updated",
    intro: greeting(recipientName),
    bodyHtml: `<tr>
      <td style="padding:0 0 16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#4B5563;">
        The password for your Genzura account was changed${escapeHtml(when)}. You can sign in with your new password.
      </td>
    </tr>
    <tr>
      <td bgcolor="#F4F5F7" style="padding:16px;border-left:3px solid #1F6FE5;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#4B5563;">
        If you did not make this change, contact your administrator immediately and reset your password.
      </td>
    </tr>`,
  });

  return {
    subject,
    html,
    text: `${greeting(recipientName)}\n\nThe password for your Genzura account was changed${when}. You can sign in with your new password.\n\nIf you did not make this change, contact your administrator immediately and reset your password.\n\nGenzura · Property Management Made Simple`,
  };
}

export function accountNotificationTemplate({
  title,
  message,
  recipientName,
  action,
  footerNote,
}: AccountNotificationEmailOptions): EmailTemplate {
  const body = escapeHtml(message).replace(/\r?\n/g, "<br />");
  const html = renderEmailLayout({
    title,
    previewText: message.slice(0, 120),
    heading: title,
    intro: greeting(recipientName),
    bodyHtml: `<tr>
      <td style="padding:0 0 12px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#4B5563;">
        ${body}
      </td>
    </tr>`,
    action,
    footerNote,
  });

  return {
    subject: title,
    html,
    text: `${greeting(recipientName)}\n\n${message}\n\nGenzura · Property Management Made Simple`,
  };
}

export { escapeHtml, renderEmailLayout, safeUrl } from "./layout";
export type { EmailAction, EmailLayoutOptions } from "./layout";
